// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title Vouch
/// @notice Refundable attendance deposits for plans with friends.
/// @dev The contract escrows native MON. Each guest precommits to a private
/// attendance code. A host can verify that code during the event, but the
/// contract cannot prove physical presence.
contract Vouch is ReentrancyGuard {
    uint32 public constant MAX_PARTICIPANTS = 10;
    uint256 public constant MAX_TITLE_LENGTH = 80;
    uint256 public constant MAX_EVENT_URI_LENGTH = 256;

    enum PactStatus {
        Open,
        Cancelled,
        Finalized
    }

    struct Pact {
        address creator;
        uint96 stakeAmount;
        uint64 joinDeadline;
        uint64 eventTime;
        uint64 checkInDeadline;
        uint32 maxParticipants;
        uint32 participantCount;
        uint32 attendeeCount;
        uint32 remainingRewardClaimants;
        PactStatus status;
        bool refundAll;
        uint256 remainingRewardPool;
        string title;
        string eventURI;
    }

    struct Participant {
        bool joined;
        bool checkedIn;
        bool claimed;
        bytes32 attendanceCommitment;
    }

    error PactNotFound();
    error InvalidStake();
    error InvalidDeadlines();
    error InvalidParticipantLimit();
    error InvalidMetadata();
    error InvalidAttendanceCommitment();
    error AttendanceCommitmentInUse();
    error PactNotOpen();
    error JoinClosed();
    error PactFull();
    error AlreadyJoined();
    error IncorrectStake();
    error NotParticipant();
    error AlreadyCheckedIn();
    error CheckInClosed();
    error InvalidAttendanceCode();
    error TooEarlyToFinalize();
    error NotCreator();
    error TooLateToCancel();
    error NothingToClaim();
    error AlreadyClaimed();
    error TransferFailed();

    event PactCreated(uint256 indexed pactId, address indexed creator, uint256 stakeAmount, uint256 eventTime);
    event ParticipantJoined(uint256 indexed pactId, address indexed participant, bytes32 attendanceCommitment);
    event ParticipantCheckedIn(uint256 indexed pactId, address indexed participant);
    event PactFinalized(uint256 indexed pactId, bool refundAll, uint256 attendeeCount, uint256 rewardPool);
    event PactCancelled(uint256 indexed pactId);
    event SettlementClaimed(uint256 indexed pactId, address indexed participant, uint256 amount);

    uint256 public nextPactId;

    mapping(uint256 pactId => Pact) private _pacts;
    mapping(uint256 pactId => address[]) private _pactParticipants;
    mapping(uint256 pactId => mapping(address participant => Participant)) public participants;
    mapping(uint256 pactId => mapping(bytes32 commitment => address participant)) private _participantByCommitment;

    /// @notice Creates a pact and joins the creator as its first participant.
    function createPact(
        string calldata title,
        string calldata eventURI,
        uint64 joinDeadline,
        uint64 eventTime,
        uint64 checkInDeadline,
        uint32 maxParticipants
    ) external payable returns (uint256 pactId) {
        if (msg.value == 0 || msg.value > type(uint96).max) revert InvalidStake();
        if (joinDeadline <= block.timestamp || eventTime <= joinDeadline || checkInDeadline <= eventTime) {
            revert InvalidDeadlines();
        }
        if (maxParticipants < 2 || maxParticipants > MAX_PARTICIPANTS) {
            revert InvalidParticipantLimit();
        }
        if (
            bytes(title).length == 0 || bytes(title).length > MAX_TITLE_LENGTH
                || bytes(eventURI).length > MAX_EVENT_URI_LENGTH
        ) revert InvalidMetadata();
        pactId = nextPactId++;
        Pact storage pact = _pacts[pactId];
        pact.creator = msg.sender;
        pact.stakeAmount = uint96(msg.value);
        pact.joinDeadline = joinDeadline;
        pact.eventTime = eventTime;
        pact.checkInDeadline = checkInDeadline;
        pact.maxParticipants = maxParticipants;
        pact.participantCount = 1;
        pact.title = title;
        pact.eventURI = eventURI;

        participants[pactId][msg.sender].joined = true;
        _pactParticipants[pactId].push(msg.sender);

        emit PactCreated(pactId, msg.sender, msg.value, eventTime);
        emit ParticipantJoined(pactId, msg.sender, bytes32(0));
    }

    /// @notice Joins an open pact with an exact deposit and a private-code commitment.
    function joinPact(uint256 pactId, bytes32 attendanceCommitment) external payable {
        Pact storage pact = _getPact(pactId);
        if (pact.status != PactStatus.Open) revert PactNotOpen();
        if (block.timestamp > pact.joinDeadline) revert JoinClosed();
        if (participants[pactId][msg.sender].joined) revert AlreadyJoined();
        if (pact.participantCount >= pact.maxParticipants) revert PactFull();
        if (msg.value != pact.stakeAmount) revert IncorrectStake();
        if (attendanceCommitment == bytes32(0)) revert InvalidAttendanceCommitment();
        if (_participantByCommitment[pactId][attendanceCommitment] != address(0)) {
            revert AttendanceCommitmentInUse();
        }

        Participant storage participant = participants[pactId][msg.sender];
        participant.joined = true;
        participant.attendanceCommitment = attendanceCommitment;
        _participantByCommitment[pactId][attendanceCommitment] = msg.sender;
        pact.participantCount += 1;
        _pactParticipants[pactId].push(msg.sender);

        emit ParticipantJoined(pactId, msg.sender, attendanceCommitment);
    }

    /// @notice Lets the creator check themselves in during the event window.
    function checkInHost(uint256 pactId) external {
        Pact storage pact = _getPact(pactId);
        if (msg.sender != pact.creator) revert NotCreator();
        _checkIn(pactId, pact, msg.sender);
    }

    /// @notice Lets the creator verify a guest by entering that guest's code.
    function checkInGuest(uint256 pactId, bytes32 attendanceCode) external {
        Pact storage pact = _getPact(pactId);
        if (msg.sender != pact.creator) revert NotCreator();

        bytes32 commitment = keccak256(abi.encodePacked(attendanceCode));
        address guest = _participantByCommitment[pactId][commitment];
        if (guest == address(0)) revert InvalidAttendanceCode();

        _checkIn(pactId, pact, guest);
    }

    /// @notice Safety fallback allowing a guest to check themselves in with their own code.
    function checkIn(uint256 pactId, bytes32 attendanceCode) external {
        Pact storage pact = _getPact(pactId);
        Participant storage participant = participants[pactId][msg.sender];
        if (keccak256(abi.encodePacked(attendanceCode)) != participant.attendanceCommitment) {
            revert InvalidAttendanceCode();
        }

        _checkIn(pactId, pact, msg.sender);
    }

    function _checkIn(uint256 pactId, Pact storage pact, address account) internal {
        Participant storage participant = participants[pactId][account];
        if (pact.status != PactStatus.Open) revert PactNotOpen();
        if (!participant.joined) revert NotParticipant();
        if (participant.checkedIn) revert AlreadyCheckedIn();
        if (block.timestamp < pact.eventTime || block.timestamp > pact.checkInDeadline) {
            revert CheckInClosed();
        }

        participant.checkedIn = true;
        pact.attendeeCount += 1;

        emit ParticipantCheckedIn(pactId, account);
    }

    /// @notice Locks the outcome after check-in closes so participants can claim.
    function finalizePact(uint256 pactId) external {
        Pact storage pact = _getPact(pactId);
        if (pact.status != PactStatus.Open) revert PactNotOpen();
        if (block.timestamp <= pact.checkInDeadline) revert TooEarlyToFinalize();

        uint32 guestAttendeeCount = pact.attendeeCount;
        if (participants[pactId][pact.creator].checkedIn) guestAttendeeCount -= 1;

        pact.status = PactStatus.Finalized;

        // If no guest checked in, refund everyone. This prevents a host from
        // checking in alone and taking every guest's deposit.
        if (guestAttendeeCount == 0) {
            pact.refundAll = true;
            emit PactFinalized(pactId, true, pact.attendeeCount, 0);
            return;
        }

        uint256 noShowCount = pact.participantCount - pact.attendeeCount;
        uint256 rewardPool = noShowCount * uint256(pact.stakeAmount);
        pact.remainingRewardPool = rewardPool;
        pact.remainingRewardClaimants = pact.attendeeCount;

        emit PactFinalized(pactId, false, pact.attendeeCount, rewardPool);
    }

    /// @notice Cancels a pact before the event. Participants claim refunds individually.
    function cancelPact(uint256 pactId) external {
        Pact storage pact = _getPact(pactId);
        if (msg.sender != pact.creator) revert NotCreator();
        if (pact.status != PactStatus.Open) revert PactNotOpen();
        if (block.timestamp >= pact.eventTime) revert TooLateToCancel();

        pact.status = PactStatus.Cancelled;
        emit PactCancelled(pactId);
    }

    /// @notice Claims a cancellation refund or finalized settlement.
    function claim(uint256 pactId) external nonReentrant returns (uint256 amount) {
        Pact storage pact = _getPact(pactId);
        Participant storage participant = participants[pactId][msg.sender];
        if (!participant.joined) revert NotParticipant();
        if (participant.claimed) revert AlreadyClaimed();

        if (pact.status == PactStatus.Cancelled || pact.refundAll) {
            amount = pact.stakeAmount;
        } else if (pact.status == PactStatus.Finalized && participant.checkedIn) {
            amount = pact.stakeAmount;

            uint256 bonus = pact.remainingRewardPool / pact.remainingRewardClaimants;
            pact.remainingRewardPool -= bonus;
            pact.remainingRewardClaimants -= 1;
            amount += bonus;
        } else {
            revert NothingToClaim();
        }

        participant.claimed = true;
        (bool success,) = payable(msg.sender).call{value: amount}("");
        if (!success) revert TransferFailed();

        emit SettlementClaimed(pactId, msg.sender, amount);
    }

    function getPact(uint256 pactId) external view returns (Pact memory) {
        Pact storage pact = _getPact(pactId);
        return pact;
    }

    function getParticipants(uint256 pactId) external view returns (address[] memory) {
        _getPact(pactId);
        return _pactParticipants[pactId];
    }

    function claimableAmount(uint256 pactId, address account) external view returns (uint256) {
        Pact storage pact = _getPact(pactId);
        Participant storage participant = participants[pactId][account];
        if (!participant.joined || participant.claimed) return 0;
        if (pact.status == PactStatus.Cancelled || pact.refundAll) return pact.stakeAmount;
        if (pact.status != PactStatus.Finalized || !participant.checkedIn) return 0;
        return pact.stakeAmount + (pact.remainingRewardPool / pact.remainingRewardClaimants);
    }

    function _getPact(uint256 pactId) internal view returns (Pact storage pact) {
        if (pactId >= nextPactId) revert PactNotFound();
        pact = _pacts[pactId];
    }
}
