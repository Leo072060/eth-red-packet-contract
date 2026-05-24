// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../src/RedPacket.sol";

contract RedPacketTest is Test {
    RedPacket redPacket;

    receive() external payable {}

    function setUp() public {
        redPacket = new RedPacket();
    }

    function testCreatePacket() public {
        uint256 startTime = block.timestamp;

        uint256 packetId = redPacket.createPacket{value: 1 ether}(10, 1 days);

        assertEq(packetId, 1);
        assertEq(redPacket.packetIdCounter(), 1);

        (
            address creator,
            uint256 totalAmount,
            uint256 remainAmount,
            uint256 totalCount,
            uint256 remainCount,
            uint256 expireTime,
            bool isActive
        ) = redPacket.getPacketInfo(packetId);

        assertEq(creator, address(this));
        assertEq(totalAmount, 1 ether);
        assertEq(remainAmount, 1 ether);
        assertEq(totalCount, 10);
        assertEq(remainCount, 10);
        assertEq(expireTime, startTime + 1 days);
        assertEq(isActive, true);
    }

    function testCreatePacketRevertsWhenCountIsZero() public {
        vm.expectRevert(bytes("Count must be between 1 and 100"));

        redPacket.createPacket{value: 1 ether}(0, 1 days);
    }

    function testCreatePacketRevertsWhenCountTooLarge() public {
        vm.expectRevert(bytes("Count must be between 1 and 100"));

        redPacket.createPacket{value: 1 ether}(101, 1 days);
    }

    function testCreatePacketRevertsWhenValueLessThanCount() public {
        vm.expectRevert(bytes("Insufficient funds"));

        redPacket.createPacket{value: 9}(10, 1 days);
    }

    function testCreatePacketRevertsWhenDurationIsZero() public {
        vm.expectRevert(bytes("Duration must be greater than 0"));

        redPacket.createPacket{value: 1 ether}(10, 0);
    }

    function testClaimPacket() public {
        uint256 packetId = redPacket.createPacket{value: 1 ether}(10, 1 days);

        address bob = address(0xB0B);
        vm.deal(bob, 1 ether);

        uint256 bobBalanceBefore = bob.balance;

        vm.prank(bob);
        redPacket.claimPacket(packetId);

        uint256 bobBalanceAfter = bob.balance;

        (,, uint256 remainAmount,, uint256 remainCount,,) = redPacket.getPacketInfo(packetId);

        assertEq(remainCount, 9);
        assertLt(remainAmount, 1 ether);
        assertGt(bobBalanceAfter, bobBalanceBefore);
    }

    function testClaimPacketRevertsWhenAlreadyClaimed() public {
        uint256 packetId = redPacket.createPacket{value: 1 ether}(10, 1 days);

        address bob = address(0xB0B);
        vm.deal(bob, 1 ether);

        vm.prank(bob);
        redPacket.claimPacket(packetId);

        vm.expectRevert(bytes("Already claimed"));
        vm.prank(bob);
        redPacket.claimPacket(packetId);
    }

    function testClaimPacketRevertsWhenExpired() public {
        uint256 packetId = redPacket.createPacket{value: 1 ether}(10, 1 days);

        vm.warp(block.timestamp + 1 days);

        address bob = address(0xB0B);
        vm.deal(bob, 1 ether);

        vm.expectRevert(bytes("Packet expired"));
        vm.prank(bob);
        redPacket.claimPacket(packetId);
    }

    function testClaimPacketRevertsWhenPacketEmpty() public {
        uint256 packetId = redPacket.createPacket{value: 1 ether}(1, 1 days);

        address bob = address(0xB0B);
        vm.deal(bob, 1 ether);

        vm.prank(bob);
        redPacket.claimPacket(packetId);

        address alice = address(0xA11CE);
        vm.deal(alice, 1 ether);

        vm.expectRevert(bytes("Packet not active"));
        vm.prank(alice);
        redPacket.claimPacket(packetId);
    }

    function testRefund() public {
        uint256 packetId = redPacket.createPacket{value: 1 ether}(10, 1 days);

        address bob = address(0xB0B);
        vm.deal(bob, 1 ether);

        vm.prank(bob);
        redPacket.claimPacket(packetId);

        uint256 balanceBefore = address(this).balance;

        vm.warp(block.timestamp + 1 days);

        redPacket.refund(packetId);

        uint256 balanceAfter = address(this).balance;

        (,, uint256 remainAmount,, uint256 remainCount,, bool isActive) = redPacket.getPacketInfo(packetId);

        assertGt(balanceAfter, balanceBefore);
        assertEq(remainAmount, 0);
        assertEq(remainCount, 0);
        assertEq(isActive, false);
    }

    function testRefundRevertsWhenNotCreator() public {
        uint256 packetId = redPacket.createPacket{value: 1 ether}(10, 1 days);

        vm.warp(block.timestamp + 1 days);

        address bob = address(0xB0B);
        vm.deal(bob, 1 ether);

        vm.expectRevert(bytes("Not creator"));
        vm.prank(bob);
        redPacket.refund(packetId);
    }

    function testRefundRevertsWhenNotExpired() public {
        uint256 packetId = redPacket.createPacket{value: 1 ether}(10, 1 days);

        vm.expectRevert(bytes("Not expired"));

        redPacket.refund(packetId);
    }

    function testRefundRevertsWhenPacketEmpty() public {
        uint256 packetId = redPacket.createPacket{value: 1 ether}(1, 1 days);

        address bob = address(0xB0B);
        vm.deal(bob, 1 ether);

        vm.prank(bob);
        redPacket.claimPacket(packetId);

        vm.warp(block.timestamp + 1 days);

        vm.expectRevert(bytes("Packet not active"));
        redPacket.refund(packetId);
    }
}
