// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {StdInvariant} from "forge-std/StdInvariant.sol";
import {Test} from "forge-std/Test.sol";
import {Vouch} from "../src/Vouch.sol";

contract VouchHandler is Test {
    uint256 public constant STAKE = 1 ether;

    Vouch public immutable vouch;
    uint256 public pactId;
    uint64 public joinDeadline;
    uint64 public eventTime;
    uint64 public checkInDeadline;
    uint256 public totalDeposited;
    uint256 public totalClaimed;

    mapping(address account => uint256 amount) public claimedBy;

    address[5] private actors;
    bool private initialized;

    constructor(Vouch vouch_) {
        vouch = vouch_;
        actors = [address(0xA11CE), address(0xB0B), address(0xCA201), address(0xD0A), address(0xE11E)];
    }

    function initialize() external {
        require(!initialized);
        initialized = true;
        joinDeadline = uint64(block.timestamp + 1 days);
        eventTime = uint64(block.timestamp + 2 days);
        checkInDeadline = uint64(block.timestamp + 2 days + 1 hours);

        for (uint256 i = 0; i < actors.length; i++) {
            vm.deal(actors[i], 100 ether);
        }

        vm.prank(actors[0]);
        pactId = vouch.createPact{value: STAKE}(
            "Invariant pact", "", joinDeadline, eventTime, checkInDeadline, uint32(actors.length)
        );
        totalDeposited = STAKE;
    }

    function join(uint256 seed) external {
        address account = actors[bound(seed, 1, actors.length - 1)];
        Vouch.Pact memory pact = vouch.getPact(pactId);
        (bool joined,,,) = vouch.participants(pactId, account);
        if (pact.status != Vouch.PactStatus.Open || block.timestamp > joinDeadline || joined) return;

        vm.prank(account);
        vouch.joinPact{value: STAKE}(pactId, _commitment(account));
        totalDeposited += STAKE;
    }

    function advanceToEvent() external {
        if (block.timestamp < eventTime) vm.warp(eventTime);
    }

    function checkIn(uint256 seed) external {
        address account = actors[seed % actors.length];
        Vouch.Pact memory pact = vouch.getPact(pactId);
        (bool joined, bool checkedIn,,) = vouch.participants(pactId, account);
        if (
            pact.status != Vouch.PactStatus.Open || !joined || checkedIn || block.timestamp < eventTime
                || block.timestamp > checkInDeadline
        ) return;

        vm.prank(actors[0]);
        if (account == actors[0]) vouch.checkInHost(pactId);
        else vouch.checkInGuest(pactId, _code(account));
    }

    function advancePastCheckIn() external {
        if (block.timestamp <= checkInDeadline) vm.warp(checkInDeadline + 1);
    }

    function finalize() external {
        Vouch.Pact memory pact = vouch.getPact(pactId);
        if (pact.status != Vouch.PactStatus.Open || block.timestamp <= checkInDeadline) return;
        vouch.finalizePact(pactId);
    }

    function cancel() external {
        Vouch.Pact memory pact = vouch.getPact(pactId);
        if (pact.status != Vouch.PactStatus.Open || block.timestamp >= eventTime) return;

        vm.prank(actors[0]);
        vouch.cancelPact(pactId);
    }

    function claim(uint256 seed) external {
        address account = actors[seed % actors.length];
        uint256 claimable = vouch.claimableAmount(pactId, account);
        if (claimable == 0) return;

        vm.prank(account);
        uint256 amount = vouch.claim(pactId);
        claimedBy[account] += amount;
        totalClaimed += amount;
    }

    function actor(uint256 index) external view returns (address) {
        return actors[index];
    }

    function _code(address account) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked("invariant-attendance-code", account));
    }

    function _commitment(address account) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(_code(account)));
    }
}

contract VouchInvariantTest is StdInvariant, Test {
    Vouch internal vouch;
    VouchHandler internal handler;

    function setUp() public {
        vouch = new Vouch();
        handler = new VouchHandler(vouch);
        handler.initialize();

        bytes4[] memory selectors = new bytes4[](7);
        selectors[0] = VouchHandler.join.selector;
        selectors[1] = VouchHandler.advanceToEvent.selector;
        selectors[2] = VouchHandler.checkIn.selector;
        selectors[3] = VouchHandler.advancePastCheckIn.selector;
        selectors[4] = VouchHandler.finalize.selector;
        selectors[5] = VouchHandler.cancel.selector;
        selectors[6] = VouchHandler.claim.selector;

        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
        targetContract(address(handler));
    }

    function invariant_AllDepositsAreAccountedFor() public view {
        assertEq(address(vouch).balance + handler.totalClaimed(), handler.totalDeposited());
    }

    function invariant_PactCountersStayConsistent() public view {
        Vouch.Pact memory pact = vouch.getPact(handler.pactId());
        assertGe(pact.participantCount, pact.attendeeCount);
        assertLe(pact.participantCount, pact.maxParticipants);
        assertEq(handler.totalDeposited(), uint256(pact.participantCount) * handler.STAKE());
    }

    function invariant_HostRewardRequiresGuestAttendance() public view {
        address host = handler.actor(0);
        Vouch.Pact memory pact = vouch.getPact(handler.pactId());
        (, bool hostCheckedIn,,) = vouch.participants(handler.pactId(), host);

        if (pact.status == Vouch.PactStatus.Finalized && !pact.refundAll && hostCheckedIn) {
            assertGe(handler.claimedBy(host) + vouch.claimableAmount(handler.pactId(), host), handler.STAKE());
        }
    }

    function invariant_EmptyRewardPoolHasNoRemainingClaimants() public view {
        Vouch.Pact memory pact = vouch.getPact(handler.pactId());
        if (pact.status == Vouch.PactStatus.Finalized && !pact.refundAll && pact.remainingRewardClaimants == 0) {
            assertEq(pact.remainingRewardPool, 0);
        }
    }
}
