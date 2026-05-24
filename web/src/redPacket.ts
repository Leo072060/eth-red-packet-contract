import type { Address } from "viem";

export const redPacketAbi = [
  {
    type: "function",
    name: "createPacket",
    stateMutability: "payable",
    inputs: [
      { name: "count", type: "uint256" },
      { name: "duration", type: "uint256" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "claimPacket",
    stateMutability: "nonpayable",
    inputs: [{ name: "packetId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "refund",
    stateMutability: "nonpayable",
    inputs: [{ name: "packetId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "getPacketInfo",
    stateMutability: "view",
    inputs: [{ name: "packetId", type: "uint256" }],
    outputs: [
      { name: "creator", type: "address" },
      { name: "totalAmount", type: "uint256" },
      { name: "remainAmount", type: "uint256" },
      { name: "totalCount", type: "uint256" },
      { name: "remainCount", type: "uint256" },
      { name: "expireTime", type: "uint256" },
      { name: "isActive", type: "bool" },
    ],
  },
  {
    type: "function",
    name: "packetIdCounter",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "event",
    name: "PacketCreated",
    inputs: [
      { name: "packetId", type: "uint256", indexed: true },
      { name: "creator", type: "address", indexed: true },
      { name: "count", type: "uint256", indexed: false },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "PacketClaimed",
    inputs: [
      { name: "packetId", type: "uint256", indexed: true },
      { name: "claimer", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "PacketRefunded",
    inputs: [
      { name: "packetId", type: "uint256", indexed: true },
      { name: "creator", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
] as const;

const rawAddress = import.meta.env.VITE_RED_PACKET_ADDRESS;

export const redPacketAddress =
  rawAddress && /^0x[a-fA-F0-9]{40}$/.test(rawAddress) && !/^0x0{40}$/.test(rawAddress)
    ? (rawAddress as Address)
    : undefined;
