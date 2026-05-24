import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Gift,
  History,
  Loader2,
  LogOut,
  PartyPopper,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Wallet,
} from "lucide-react";
import { formatEther, parseEther, type Address, type Hash } from "viem";
import {
  useAccount,
  useConnect,
  useDisconnect,
  usePublicClient,
  useReadContract,
  useSwitchChain,
  useWriteContract,
} from "wagmi";
import { redPacketAbi, redPacketAddress } from "./redPacket";
import { anvil } from "./wagmi";

type PacketInfo = {
  creator: Address;
  totalAmount: bigint;
  remainAmount: bigint;
  totalCount: bigint;
  remainCount: bigint;
  expireTime: bigint;
  isActive: boolean;
};

type RecentEvent = {
  key: string;
  kind: "created" | "claimed" | "refunded";
  packetId: string;
  actor: string;
  amount: string;
  blockNumber: bigint;
};

type Notice = {
  tone: "success" | "error" | "info";
  title: string;
  detail?: string;
  hash?: Hash;
};

const durationOptions = [
  { label: "10 min", seconds: 600 },
  { label: "1 hour", seconds: 3600 },
  { label: "1 day", seconds: 86400 },
  { label: "7 days", seconds: 604800 },
];

function shortAddress(value?: string) {
  if (!value) return "Not connected";
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}

function formatEth(value?: bigint) {
  if (value === undefined) return "-";
  const text = formatEther(value);
  const [whole, decimals = ""] = text.split(".");
  const trimmed = decimals.slice(0, 5).replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed} ETH` : `${whole} ETH`;
}

function formatError(error: unknown) {
  if (error instanceof Error) {
    if (error.message.includes("User rejected")) return "Transaction rejected in wallet.";
    if (error.message.includes("Packet not found")) return "Packet not found.";
    if (error.message.includes("Already claimed")) return "This wallet already claimed that packet.";
    if (error.message.includes("Packet expired")) return "This packet has expired.";
    if (error.message.includes("Not creator")) return "Only the packet creator can refund.";
    if (error.message.includes("Not expired")) return "This packet has not expired yet.";
    if (error.message.includes("Packet not active")) return "This packet is not active.";
    return error.message.split("\n")[0] || "Something went wrong.";
  }
  return "Something went wrong.";
}

function getPacketStatus(packet?: PacketInfo) {
  if (!packet) return { label: "No packet loaded", tone: "neutral" as const };
  const now = Math.floor(Date.now() / 1000);
  if (!packet.isActive) return { label: "Closed", tone: "muted" as const };
  if (Number(packet.expireTime) <= now) return { label: "Expired", tone: "warning" as const };
  return { label: "Active", tone: "success" as const };
}

function parsePacketId(value: string) {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return 0n;
  return BigInt(trimmed);
}

function packetFromResult(result: readonly [Address, bigint, bigint, bigint, bigint, bigint, boolean]): PacketInfo {
  return {
    creator: result[0],
    totalAmount: result[1],
    remainAmount: result[2],
    totalCount: result[3],
    remainCount: result[4],
    expireTime: result[5],
    isActive: result[6],
  };
}

export function App() {
  const { address, chain, isConnected } = useAccount();
  const { connect, connectors, isPending: isConnectPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitchPending } = useSwitchChain();
  const publicClient = usePublicClient({ chainId: anvil.id });
  const { writeContractAsync, isPending: isWritePending } = useWriteContract();

  const [ethAmount, setEthAmount] = useState("0.1");
  const [claimCount, setClaimCount] = useState("8");
  const [duration, setDuration] = useState(durationOptions[2].seconds);
  const [lookupId, setLookupId] = useState("1");
  const [notice, setNotice] = useState<Notice>({
    tone: "info",
    title: "Ready for local Anvil",
    detail: "Deploy the contract, add its address to web/.env, then connect your wallet.",
  });
  const [recentEvents, setRecentEvents] = useState<RecentEvent[]>([]);
  const [isEventsLoading, setIsEventsLoading] = useState(false);
  const [activeHash, setActiveHash] = useState<Hash>();

  const hasContract = Boolean(redPacketAddress);
  const isWrongNetwork = isConnected && chain?.id !== anvil.id;
  const lookupPacketId = parsePacketId(lookupId);
  const canReadPacket = hasContract && lookupPacketId > 0n;

  const counter = useReadContract({
    address: redPacketAddress,
    abi: redPacketAbi,
    functionName: "packetIdCounter",
    query: {
      enabled: hasContract,
      refetchInterval: 8_000,
    },
  });

  const packetQuery = useReadContract({
    address: redPacketAddress,
    abi: redPacketAbi,
    functionName: "getPacketInfo",
    args: [lookupPacketId],
    query: {
      enabled: canReadPacket,
      retry: false,
    },
  });

  const packet = useMemo(() => {
    return packetQuery.data ? packetFromResult(packetQuery.data) : undefined;
  }, [packetQuery.data]);

  const status = getPacketStatus(packet);
  const isCreator = address && packet?.creator.toLowerCase() === address.toLowerCase();
  const isExpired = packet ? Number(packet.expireTime) <= Math.floor(Date.now() / 1000) : false;
  const isBusy = isWritePending || Boolean(activeHash);

  const refreshEvents = useCallback(async () => {
    if (!publicClient || !redPacketAddress) return;
    setIsEventsLoading(true);
    try {
      const latest = await publicClient.getBlockNumber();
      const fromBlock = latest > 5_000n ? latest - 5_000n : 0n;
      const [created, claimed, refunded] = await Promise.all([
        publicClient.getContractEvents({
          address: redPacketAddress,
          abi: redPacketAbi,
          eventName: "PacketCreated",
          fromBlock,
          toBlock: latest,
        }),
        publicClient.getContractEvents({
          address: redPacketAddress,
          abi: redPacketAbi,
          eventName: "PacketClaimed",
          fromBlock,
          toBlock: latest,
        }),
        publicClient.getContractEvents({
          address: redPacketAddress,
          abi: redPacketAbi,
          eventName: "PacketRefunded",
          fromBlock,
          toBlock: latest,
        }),
      ]);

      const mapped: RecentEvent[] = [
        ...created.map((log) => ({
          key: `${log.transactionHash}-${log.logIndex}`,
          kind: "created" as const,
          packetId: String(log.args.packetId ?? "-"),
          actor: String(log.args.creator ?? ""),
          amount: formatEth(log.args.amount),
          blockNumber: log.blockNumber ?? 0n,
        })),
        ...claimed.map((log) => ({
          key: `${log.transactionHash}-${log.logIndex}`,
          kind: "claimed" as const,
          packetId: String(log.args.packetId ?? "-"),
          actor: String(log.args.claimer ?? ""),
          amount: formatEth(log.args.amount),
          blockNumber: log.blockNumber ?? 0n,
        })),
        ...refunded.map((log) => ({
          key: `${log.transactionHash}-${log.logIndex}`,
          kind: "refunded" as const,
          packetId: String(log.args.packetId ?? "-"),
          actor: String(log.args.creator ?? ""),
          amount: formatEth(log.args.amount),
          blockNumber: log.blockNumber ?? 0n,
        })),
      ];

      setRecentEvents(mapped.sort((a, b) => Number(b.blockNumber - a.blockNumber)).slice(0, 8));
    } catch (error) {
      setNotice({
        tone: "error",
        title: "Could not load events",
        detail: formatError(error),
      });
    } finally {
      setIsEventsLoading(false);
    }
  }, [publicClient]);

  useEffect(() => {
    void refreshEvents();
  }, [refreshEvents]);

  async function runTransaction(title: string, action: () => Promise<Hash>) {
    if (!publicClient) {
      setNotice({ tone: "error", title: "Local RPC is not available", detail: "Start Anvil at http://127.0.0.1:8545." });
      return;
    }

    try {
      setNotice({ tone: "info", title });
      const hash = await action();
      setActiveHash(hash);
      setNotice({ tone: "info", title: "Waiting for confirmation", hash });
      await publicClient.waitForTransactionReceipt({ hash });
      setNotice({ tone: "success", title: "Transaction confirmed", hash });
      await Promise.all([counter.refetch(), packetQuery.refetch(), refreshEvents()]);
    } catch (error) {
      setNotice({ tone: "error", title: "Transaction failed", detail: formatError(error) });
    } finally {
      setActiveHash(undefined);
    }
  }

  async function createPacket() {
    if (!redPacketAddress) {
      setNotice({ tone: "error", title: "Missing contract address", detail: "Set VITE_RED_PACKET_ADDRESS in web/.env." });
      return;
    }
    const contractAddress = redPacketAddress;
    const count = Number(claimCount);
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      setNotice({ tone: "error", title: "Invalid claim count", detail: "Choose a count from 1 to 100." });
      return;
    }

    await runTransaction("Creating packet", async () => {
      return writeContractAsync({
        address: contractAddress,
        abi: redPacketAbi,
        functionName: "createPacket",
        args: [BigInt(count), BigInt(duration)],
        value: parseEther(ethAmount || "0"),
      });
    });
  }

  async function claimPacket() {
    if (!redPacketAddress || lookupPacketId <= 0n) return;
    const contractAddress = redPacketAddress;
    await runTransaction("Claiming packet", async () => {
      return writeContractAsync({
        address: contractAddress,
        abi: redPacketAbi,
        functionName: "claimPacket",
        args: [lookupPacketId],
      });
    });
  }

  async function refundPacket() {
    if (!redPacketAddress || lookupPacketId <= 0n) return;
    const contractAddress = redPacketAddress;
    await runTransaction("Refunding packet", async () => {
      return writeContractAsync({
        address: contractAddress,
        abi: redPacketAbi,
        functionName: "refund",
        args: [lookupPacketId],
      });
    });
  }

  return (
    <main className="app-shell">
      <section className="hero-band">
        <nav className="topbar" aria-label="Application">
          <div className="brand">
            <span className="brand-mark">
              <Gift size={22} />
            </span>
            <div>
              <strong>RedPacket</strong>
              <span>ETH envelope dApp</span>
            </div>
          </div>

          <div className="wallet-bar">
            <div className={`network-pill ${isWrongNetwork ? "danger" : "ok"}`}>
              <span />
              {chain?.name ?? "Anvil"}
            </div>
            {isConnected ? (
              <>
                <button
                  className="icon-button"
                  type="button"
                  title="Switch to Anvil"
                  disabled={!isWrongNetwork || isSwitchPending}
                  onClick={() => switchChain({ chainId: anvil.id })}
                >
                  <RefreshCw size={18} />
                </button>
                <button className="wallet-button" type="button" onClick={() => disconnect()}>
                  <LogOut size={18} />
                  {shortAddress(address)}
                </button>
              </>
            ) : (
              <button
                className="wallet-button"
                type="button"
                disabled={isConnectPending || connectors.length === 0}
                onClick={() => connect({ connector: connectors[0] })}
              >
                <Wallet size={18} />
                Connect Wallet
              </button>
            )}
          </div>
        </nav>

        <div className="hero-grid">
          <div className="hero-copy">
            <div className="eyebrow">
              <PartyPopper size={16} />
              Built for local Anvil demos
            </div>
            <h1>Send ETH like a lucky red envelope.</h1>
            <p>
              Create a packet, let friends claim randomized shares, and refund what remains after expiry. Fast enough for
              a hackathon demo, honest enough for a smart contract prototype.
            </p>
          </div>

          <div className="status-panel" aria-label="Contract status">
            <div>
              <span className="muted-label">Contract</span>
              <strong>{redPacketAddress ? shortAddress(redPacketAddress) : "Not configured"}</strong>
            </div>
            <div>
              <span className="muted-label">Latest Packet</span>
              <strong>#{counter.data?.toString() ?? "0"}</strong>
            </div>
            <div>
              <span className="muted-label">Wallet</span>
              <strong>{shortAddress(address)}</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="workspace">
        {!hasContract && (
          <div className="notice error">
            <AlertCircle size={18} />
            <div>
              <strong>Contract address missing</strong>
              <span>Set VITE_RED_PACKET_ADDRESS in web/.env, then restart the dev server.</span>
            </div>
          </div>
        )}

        {isWrongNetwork && (
          <div className="notice error">
            <AlertCircle size={18} />
            <div>
              <strong>Wrong network</strong>
              <span>Switch your wallet to Anvil chain ID 31337 before sending transactions.</span>
            </div>
          </div>
        )}

        <div className={`notice ${notice.tone}`}>
          {notice.tone === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <div>
            <strong>{notice.title}</strong>
            {notice.detail && <span>{notice.detail}</span>}
            {notice.hash && <code>{notice.hash}</code>}
          </div>
        </div>

        <div className="content-grid">
          <section className="panel create-panel">
            <div className="panel-heading">
              <div>
                <span className="muted-label">Create</span>
                <h2>New Packet</h2>
              </div>
              <Send size={20} />
            </div>

            <label className="field">
              <span>Total ETH</span>
              <input value={ethAmount} inputMode="decimal" onChange={(event) => setEthAmount(event.target.value)} />
            </label>

            <div className="two-fields">
              <label className="field">
                <span>Claims</span>
                <input value={claimCount} inputMode="numeric" onChange={(event) => setClaimCount(event.target.value)} />
              </label>
              <label className="field">
                <span>Duration</span>
                <select value={duration} onChange={(event) => setDuration(Number(event.target.value))}>
                  {durationOptions.map((option) => (
                    <option key={option.seconds} value={option.seconds}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              className="primary-action"
              type="button"
              disabled={!isConnected || !hasContract || isWrongNetwork || isBusy}
              onClick={() => void createPacket()}
            >
              {isBusy ? <Loader2 className="spin" size={18} /> : <Gift size={18} />}
              Create Red Packet
            </button>
          </section>

          <section className="panel packet-panel">
            <div className="panel-heading">
              <div>
                <span className="muted-label">Packet</span>
                <h2>Lookup & Actions</h2>
              </div>
              <ReceiptText size={20} />
            </div>

            <div className="lookup-row">
              <label className="field">
                <span>Packet ID</span>
                <input value={lookupId} inputMode="numeric" onChange={(event) => setLookupId(event.target.value)} />
              </label>
              <button
                className="icon-button square"
                type="button"
                title="Refresh packet"
                disabled={!canReadPacket}
                onClick={() => packetQuery.refetch()}
              >
                <Search size={18} />
              </button>
            </div>

            <div className="packet-card">
              <div className="packet-card-head">
                <span className={`status-badge ${status.tone}`}>{status.label}</span>
                <strong>#{lookupId || "-"}</strong>
              </div>

              {packetQuery.isError ? (
                <div className="empty-state">No packet found for this ID.</div>
              ) : (
                <div className="stats-grid">
                  <div>
                    <span>Creator</span>
                    <strong>{shortAddress(packet?.creator)}</strong>
                  </div>
                  <div>
                    <span>Remaining</span>
                    <strong>{formatEth(packet?.remainAmount)}</strong>
                  </div>
                  <div>
                    <span>Total</span>
                    <strong>{formatEth(packet?.totalAmount)}</strong>
                  </div>
                  <div>
                    <span>Claims Left</span>
                    <strong>
                      {packet ? `${packet.remainCount.toString()} / ${packet.totalCount.toString()}` : "-"}
                    </strong>
                  </div>
                </div>
              )}

              <div className="expiry-row">
                <Clock3 size={16} />
                {packet
                  ? new Date(Number(packet.expireTime) * 1000).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                  : "Load a packet to see expiry"}
              </div>
            </div>

            <div className="action-row">
              <button
                className="secondary-action"
                type="button"
                disabled={!isConnected || !packet?.isActive || isWrongNetwork || isBusy}
                onClick={() => void claimPacket()}
              >
                <Gift size={18} />
                Claim
              </button>
              <button
                className="secondary-action"
                type="button"
                disabled={!isConnected || !isCreator || !isExpired || !packet?.isActive || isWrongNetwork || isBusy}
                onClick={() => void refundPacket()}
              >
                <RotateCcw size={18} />
                Refund
              </button>
            </div>
          </section>

          <section className="panel events-panel">
            <div className="panel-heading">
              <div>
                <span className="muted-label">Activity</span>
                <h2>Recent Events</h2>
              </div>
              <button
                className="icon-button"
                type="button"
                title="Refresh events"
                disabled={isEventsLoading}
                onClick={() => void refreshEvents()}
              >
                <History size={18} />
              </button>
            </div>

            <div className="event-list">
              {recentEvents.length === 0 ? (
                <div className="empty-state">No packet events yet.</div>
              ) : (
                recentEvents.map((event) => (
                  <article className="event-item" key={event.key}>
                    <div className={`event-icon ${event.kind}`}>
                      <Gift size={16} />
                    </div>
                    <div>
                      <strong>
                        Packet #{event.packetId} {event.kind}
                      </strong>
                      <span>
                        {event.amount} by {shortAddress(event.actor)}
                      </span>
                    </div>
                    <code>#{event.blockNumber.toString()}</code>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
