# ETH Red Packet Smart Contract

ETH Red Packet Smart Contract is a simple Ethereum smart contract project for creating and claiming ETH red packets, inspired by the "grab a red envelope" experience in social payment apps.

The project was built with Foundry as a Solidity learning and hackathon prototype. A creator deposits ETH, chooses how many people can claim, and sets an expiry time. Claimers can each grab once, receive a pseudo-random share, and the creator can refund any remaining ETH after expiry.

## Features

- Create ETH red packets with configurable claim count and duration
- One claim per address per packet
- Randomized ETH allocation while reserving enough balance for remaining claimers
- Automatic packet deactivation when fully claimed
- Creator refund after expiry
- Read-only packet info query
- Foundry test coverage for creation, claiming, expiry, refund, and revert cases

## Screenshots

Current local demo UI:

![ETH Red Packet dApp hero and wallet preview](pictures/Snipaste_2026-05-24_23-00-36.png)

![ETH Red Packet dApp packet actions preview](pictures/Snipaste_2026-05-24_23-00-43.png)

## Contract

The main contract is [src/RedPacket.sol](src/RedPacket.sol).

Core functions:

- `createPacket(uint256 count, uint256 duration)` creates a packet and deposits ETH
- `claimPacket(uint256 packetId)` claims one share from an active packet
- `refund(uint256 packetId)` refunds remaining ETH to the creator after expiry
- `getPacketInfo(uint256 packetId)` returns public packet state

> Note: the current randomness uses block data and is suitable for a learning prototype, local demos, and hackathon exploration. A production version should use a stronger randomness source such as Chainlink VRF or a commit-reveal scheme.

## Tech Stack

- Solidity `^0.8.20`
- Foundry
- forge-std
- Vite + React + TypeScript
- wagmi + viem

## Getting Started

Install Foundry if needed:

```sh
curl -L https://foundry.paradigm.xyz | bash
foundryup
```

Install dependencies:

```sh
forge install
```

Build:

```sh
forge build
```

Run tests:

```sh
forge test -vv
```

Format:

```sh
forge fmt
```

## Deploy

Start a local chain:

```sh
anvil
```

Deploy to local Anvil:

```sh
forge script script/DeployRedPacket.s.sol:DeployRedPacket \
  --rpc-url http://127.0.0.1:8545 \
  --private-key <ANVIL_PRIVATE_KEY> \
  --broadcast
```

For a testnet, replace the RPC URL and private key with your own values.

## Frontend

The dApp frontend lives in [web](web) and targets local Anvil by default.

1. Start Anvil:

```sh
anvil
```

2. Deploy the contract:

```sh
forge script script/DeployRedPacket.s.sol:DeployRedPacket \
  --rpc-url http://127.0.0.1:8545 \
  --private-key <ANVIL_PRIVATE_KEY> \
  --broadcast
```

3. Configure the frontend contract address:

```sh
cp web/.env.example web/.env
```

Then edit `web/.env` and set `VITE_RED_PACKET_ADDRESS` to the deployed contract address.

4. Run the frontend:

```sh
cd web
npm install
npm run dev
```

Open the local Vite URL, connect a wallet on chain ID `31337`, and use the app to create, inspect, claim, and refund red packets.

## Tests

The test suite is in [test/RedPacket.t.sol](test/RedPacket.t.sol) and currently covers:

- Successful packet creation
- Invalid create parameters
- Successful claim
- Duplicate claim rejection
- Expired packet rejection
- Empty packet behavior
- Successful creator refund
- Unauthorized and early refund rejection

## Project Notes

[COURSE.md](COURSE.md) contains the learning log and design notes behind the project.
