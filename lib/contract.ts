import { isAddress, parseAbi, type Address } from "viem";

export const vouchAbi = parseAbi([
  "struct Pact { address creator; uint96 stakeAmount; uint64 joinDeadline; uint64 eventTime; uint64 checkInDeadline; uint32 maxParticipants; uint32 participantCount; uint32 attendeeCount; uint32 remainingRewardClaimants; uint8 status; bool refundAll; uint256 remainingRewardPool; string title; string eventURI; }",
  "function createPact(string title, string eventURI, uint64 joinDeadline, uint64 eventTime, uint64 checkInDeadline, uint32 maxParticipants) payable returns (uint256 pactId)",
  "function joinPact(uint256 pactId, bytes32 attendanceCommitment) payable",
  "function checkInHost(uint256 pactId)",
  "function checkInGuest(uint256 pactId, bytes32 attendanceCode)",
  "function checkIn(uint256 pactId, bytes32 attendanceCode)",
  "function finalizePact(uint256 pactId)",
  "function cancelPact(uint256 pactId)",
  "function claim(uint256 pactId) returns (uint256 amount)",
  "function getPact(uint256 pactId) view returns (Pact)",
  "function getParticipants(uint256 pactId) view returns (address[])",
  "function participants(uint256 pactId, address participant) view returns (bool joined, bool checkedIn, bool claimed, bytes32 attendanceCommitment)",
  "function claimableAmount(uint256 pactId, address account) view returns (uint256)",
  "event PactCreated(uint256 indexed pactId, address indexed creator, uint256 stakeAmount, uint256 eventTime)",
]);

const configuredAddress = process.env.NEXT_PUBLIC_ATTENDANCE_BOND_ADDRESS;

export const vouchAddress: Address | undefined =
  configuredAddress && isAddress(configuredAddress) ? configuredAddress : undefined;
