// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract RedPacket {
    struct Packet {
        address creator;
        uint256 totalAmount;
        uint256 remainAmount;
        uint256 totalCount;
        uint256 remainCount;
        uint256 expireTime;
        bool isActive;
        mapping(address => bool) claimed;
    }

    mapping(uint256 => Packet) private packets;
    uint256 public packetIdCounter;

    event PacketCreated(uint256 indexed packetId, address indexed creator, uint256 count, uint256 amount);
    event PacketClaimed(uint256 indexed packetId, address indexed claimer, uint256 amount);
    event PacketRefunded(uint256 indexed packetId, address indexed creator, uint256 amount);

    function createPacket(uint256 count, uint256 duration) external payable returns (uint256) {
        require(count >= 1 && count <= 100, "Count must be between 1 and 100");
        require(msg.value >= count, "Insufficient funds");
        require(duration > 0, "Duration must be greater than 0");

        uint256 packetId = ++packetIdCounter;
        Packet storage packet = packets[packetId];
        packet.creator = msg.sender;
        packet.totalAmount = msg.value;
        packet.remainAmount = msg.value;
        packet.totalCount = count;
        packet.remainCount = count;
        packet.expireTime = block.timestamp + duration;
        packet.isActive = true;

        emit PacketCreated(packetId, msg.sender, count, msg.value);
        return packetId;
    }

    function _randomAmount(uint256 packetId) private view returns (uint256) {
        Packet storage packet = packets[packetId];
        if (packet.remainCount == 1) {
            return packet.remainAmount;
        }
        uint256 maxByAverage = (packet.remainAmount * 2) / packet.remainCount;
        uint256 maxByReserve = packet.remainAmount - (packet.remainCount - 1);
        uint256 maxAmount = maxByAverage < maxByReserve ? maxByAverage : maxByReserve;
        return (uint256(
                keccak256(
                abi.encodePacked(
                block.timestamp, block.prevrandao, msg.sender, packetId, packet.remainAmount, packet.remainCount
            )
            )
            )
                % maxAmount) + 1;
    }

    function claimPacket(uint256 packetId) external {
        Packet storage packet = packets[packetId];

        require(packet.isActive, "Packet not active");
        require(block.timestamp < packet.expireTime, "Packet expired");
        require(packet.remainCount > 0, "No packets left");
        require(!packet.claimed[msg.sender], "Already claimed");

        uint256 amount = _randomAmount(packetId);

        packet.claimed[msg.sender] = true;
        packet.remainAmount -= amount;
        packet.remainCount -= 1;

        if (packet.remainCount == 0) {
            packet.isActive = false;
        }

        (bool success,) = payable(msg.sender).call{value: amount}("");
        require(success, "Transfer failed");

        emit PacketClaimed(packetId, msg.sender, amount);
    }

    function refund(uint256 packetId) external {
        Packet storage packet = packets[packetId];

        require(packet.isActive, "Packet not active");
        require(msg.sender == packet.creator, "Not creator");
        require(block.timestamp >= packet.expireTime, "Not expired");
        require(packet.remainAmount > 0, "No funds left");

        uint256 amount = packet.remainAmount;

        packet.remainAmount = 0;
        packet.remainCount = 0;
        packet.isActive = false;

        (bool success,) = payable(msg.sender).call{value: amount}("");
        require(success, "Refund failed");

        emit PacketRefunded(packetId, msg.sender, amount);
    }

    function getPacketInfo(uint256 packetId)
        external
        view
        returns (
            address creator,
            uint256 totalAmount,
            uint256 remainAmount,
            uint256 totalCount,
            uint256 remainCount,
            uint256 expireTime,
            bool isActive
        )
    {
        Packet storage packet = packets[packetId];
        require(packet.creator != address(0), "Packet not found");

        return (
            packet.creator,
            packet.totalAmount,
            packet.remainAmount,
            packet.totalCount,
            packet.remainCount,
            packet.expireTime,
            packet.isActive
        );
    }
}
