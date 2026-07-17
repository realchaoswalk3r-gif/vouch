"use client";

import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, LockKeyhole, UserRoundCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { keccak256, type Address, type Hex } from "viem";
import {
  useAccount,
  usePublicClient,
  useReadContract,
  useReadContracts,
  useWriteContract,
} from "wagmi";
import { PactDetails } from "@/components/pact-details";
import { PactSidebar, type PactAction } from "@/components/pact-sidebar";
import {
  attendanceCodeBytes,
  attendanceCodeStorageKey,
  createAttendanceCode,
  formatAttendanceCode,
} from "@/lib/attendance-code";
import { monadTestnet } from "@/lib/chain";
import { vouchAbi, vouchAddress } from "@/lib/contract";
import { transactionError } from "@/lib/errors";
import { formatDate, formatMon } from "@/lib/format";

type ParticipantState = readonly [boolean, boolean, boolean, Hex];

function getPhase(
  status: number,
  refundAll: boolean,
  now: bigint,
  joinDeadline: bigint,
  eventTime: bigint,
  checkInDeadline: bigint,
) {
  if (status === 1) return { label: "Cancelled · refunds open", tone: "red" };
  if (status === 2) {
    return {
      label: refundAll ? "Settled · full refunds" : "Settled · claims open",
      tone: "blue",
    };
  }
  if (now > checkInDeadline) return { label: "Ready to settle", tone: "amber" };
  if (now >= eventTime) return { label: "Check-in open", tone: "amber" };
  if (now > joinDeadline) return { label: "Plan locked", tone: "blue" };
  return { label: "Joining open", tone: "green" };
}

export function PactView({ pactId }: { pactId: bigint }) {
  const queryClient = useQueryClient();
  const publicClient = usePublicClient();
  const { address, chainId, isConnected } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const [now, setNow] = useState(() => Date.now());
  const [origin, setOrigin] = useState("");
  const [attendanceCode, setAttendanceCode] = useState("");
  const [guestCode, setGuestCode] = useState("");
  const [guestCodeError, setGuestCodeError] = useState<string>();
  const [txStatus, setTxStatus] = useState<"idle" | "wallet" | "chain" | "done">("idle");
  const [txLabel, setTxLabel] = useState("");
  const [txHash, setTxHash] = useState<Hex>();
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState<"code" | "invite">();

  const contractAddress = vouchAddress;
  const contractReady = Boolean(contractAddress);

  const {
    data: pact,
    isLoading: pactLoading,
    isError: pactError,
  } = useReadContract({
    address: contractAddress,
    abi: vouchAbi,
    functionName: "getPact",
    args: [pactId],
    chainId: monadTestnet.id,
    query: { enabled: contractReady },
  });

  const { data: participantAddresses = [] } = useReadContract({
    address: contractAddress,
    abi: vouchAbi,
    functionName: "getParticipants",
    args: [pactId],
    chainId: monadTestnet.id,
    query: { enabled: contractReady && Boolean(pact) },
  });

  const participantContracts = participantAddresses.map((participant) => ({
    address: contractAddress,
    abi: vouchAbi,
    functionName: "participants" as const,
    args: [pactId, participant] as const,
    chainId: monadTestnet.id,
  }));

  const { data: participantReads } = useReadContracts({
    contracts: participantContracts,
    query: { enabled: contractReady && participantContracts.length > 0 },
  });

  const { data: claimable = 0n } = useReadContract({
    address: contractAddress,
    abi: vouchAbi,
    functionName: "claimableAmount",
    args: address ? [pactId, address] : undefined,
    chainId: monadTestnet.id,
    query: { enabled: contractReady && Boolean(pact && address) },
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    const frame = window.requestAnimationFrame(() => setOrigin(window.location.origin));
    return () => {
      window.clearInterval(timer);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setAttendanceCode(
        address ? (localStorage.getItem(attendanceCodeStorageKey(pactId, address)) ?? "") : "",
      );
    });
    return () => window.cancelAnimationFrame(frame);
  }, [address, pactId]);

  let accountState: ParticipantState = [false, false, false, "0x"];
  if (address) {
    const index = participantAddresses.findIndex(
      (participant) => participant.toLowerCase() === address.toLowerCase(),
    );
    const result = index >= 0 ? participantReads?.[index]?.result : undefined;
    accountState = (result as ParticipantState | undefined) ?? accountState;
  }

  const accountCheckedIn = accountState[1];

  useEffect(() => {
    if (!address || !accountCheckedIn) return;
    const frame = window.requestAnimationFrame(() => {
      localStorage.removeItem(attendanceCodeStorageKey(pactId, address));
      setAttendanceCode("");
    });
    return () => window.cancelAnimationFrame(frame);
  }, [accountCheckedIn, address, pactId]);

  const runTransaction = async (label: string, send: () => Promise<Hex>, onSuccess?: () => void) => {
    if (!publicClient) return;
    setError(undefined);
    setTxHash(undefined);
    setTxLabel(label);
    setTxStatus("wallet");
    try {
      const hash = await send();
      setTxHash(hash);
      setTxStatus("chain");
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error(`${label} transaction reverted.`);
      onSuccess?.();
      setTxStatus("done");
      await queryClient.invalidateQueries();
      window.setTimeout(() => setTxStatus("idle"), 2200);
    } catch (caught) {
      setTxStatus("idle");
      setError(transactionError(caught));
    }
  };

  const copy = async (value: string, label: "code" | "invite") => {
    await navigator.clipboard.writeText(value);
    setCopied(label);
    window.setTimeout(() => setCopied(undefined), 1400);
  };

  if (!contractAddress) {
    return (
      <main className="shell page-shell">
        <section className="setup-card">
          <div className="setup-icon">
            <LockKeyhole />
          </div>
          <div>
            <span className="card-kicker">Contract not configured</span>
            <h1>This Vouch will be available after deployment.</h1>
          </div>
        </section>
      </main>
    );
  }

  if (pactLoading) {
    return (
      <main className="shell page-shell">
        <div className="loading-card">
          <LoaderCircle className="spin" /> Loading Vouch #{pactId.toString()}…
        </div>
      </main>
    );
  }

  if (pactError || !pact) {
    return (
      <main className="shell page-shell">
        <div className="empty-state">
          <h1>Vouch #{pactId.toString()} was not found.</h1>
          <p>Check the invitation link and try again.</p>
        </div>
      </main>
    );
  }

  const currentSeconds = BigInt(Math.floor(now / 1000));
  const status = Number(pact.status);
  const isCreator = Boolean(address && address.toLowerCase() === pact.creator.toLowerCase());
  const [joined, checkedIn, claimed] = accountState;
  const checkInOpen =
    status === 0 && currentSeconds >= pact.eventTime && currentSeconds <= pact.checkInDeadline;
  const canJoin =
    status === 0 &&
    currentSeconds <= pact.joinDeadline &&
    !joined &&
    pact.participantCount < pact.maxParticipants;
  const canFinalize = status === 0 && currentSeconds > pact.checkInDeadline;
  const canCancel = status === 0 && isCreator && currentSeconds < pact.eventTime;
  const canClaim = claimable > 0n && !claimed;
  const inviteURL = origin ? `${origin}/pact/${pactId}` : "";
  const codeBytes = attendanceCodeBytes(attendanceCode);

  const phase = getPhase(
    status,
    pact.refundAll,
    currentSeconds,
    pact.joinDeadline,
    pact.eventTime,
    pact.checkInDeadline,
  );

  const participantRows = participantAddresses.map((participant, index) => {
    const result = participantReads?.[index]?.result as ParticipantState | undefined;
    return {
      address: participant as Address,
      checkedIn: result?.[1] ?? false,
      claimed: result?.[2] ?? false,
      isHost: participant.toLowerCase() === pact.creator.toLowerCase(),
    };
  });

  let action: PactAction = {
    title: "Nothing to do here",
    description: "This wallet didn’t join this Vouch.",
  };

  if (!isConnected) {
    action = {
      title: "Connect your wallet",
      description: "Connect to join or manage this Vouch.",
    };
  } else if (chainId !== monadTestnet.id) {
    action = {
      title: "Wrong network",
      description: "Switch to Monad Testnet using the wallet button above.",
    };
  } else if (canClaim) {
    action = {
      title: "Your deposit is ready",
      description: `You can claim ${formatMon(claimable)} now.`,
      button: {
        label: <>Claim {formatMon(claimable)}</>,
        run: () => {
          void runTransaction("Claiming", () =>
            writeContractAsync({
              address: contractAddress,
              abi: vouchAbi,
              functionName: "claim",
              args: [pactId],
              chainId: monadTestnet.id,
            }),
          );
        },
      },
    };
  } else if (canFinalize) {
    action = {
      title: "Check-in is over",
      description: "Settle this Vouch so everyone can claim.",
      button: {
        label: "Settle Vouch",
        run: () => {
          void runTransaction("Settling Vouch", () =>
            writeContractAsync({
              address: contractAddress,
              abi: vouchAbi,
              functionName: "finalizePact",
              args: [pactId],
              chainId: monadTestnet.id,
            }),
          );
        },
      },
    };
  } else if (canJoin) {
    action = {
      title: "Join this Vouch",
      description: `Put down ${formatMon(pact.stakeAmount)} and get your attendance code.`,
      button: {
        label: <>Join for {formatMon(pact.stakeAmount)}</>,
        run: () => {
          if (!address) return;
          const code = createAttendanceCode();
          const bytes = attendanceCodeBytes(code);
          if (!bytes) return;

          localStorage.setItem(attendanceCodeStorageKey(pactId, address), code);
          setAttendanceCode(code);
          void runTransaction("Joining Vouch", () =>
            writeContractAsync({
              address: contractAddress,
              abi: vouchAbi,
              functionName: "joinPact",
              args: [pactId, keccak256(bytes)],
              value: pact.stakeAmount,
              chainId: monadTestnet.id,
            }),
          );
        },
      },
    };
  } else if (isCreator && joined && !checkedIn && checkInOpen) {
    action = {
      title: "Check yourself in",
      description: `Check-in closes ${formatDate(pact.checkInDeadline)}.`,
      button: {
        label: (
          <>
            <UserRoundCheck size={18} /> Check in as host
          </>
        ),
        run: () => {
          void runTransaction("Checking in host", () =>
            writeContractAsync({
              address: contractAddress,
              abi: vouchAbi,
              functionName: "checkInHost",
              args: [pactId],
              chainId: monadTestnet.id,
            }),
          );
        },
      },
    };
  } else if (joined && !checkedIn && checkInOpen && codeBytes) {
    action = {
      title: "Show your code to the host",
      description: "Give the host your code. If they’re busy, you can check yourself in.",
      button: {
        label: "Check myself in",
        run: () => {
          void runTransaction("Checking in", () =>
            writeContractAsync({
              address: contractAddress,
              abi: vouchAbi,
              functionName: "checkIn",
              args: [pactId, codeBytes],
              chainId: monadTestnet.id,
            }),
          );
        },
      },
    };
  } else if (joined && !checkedIn && checkInOpen) {
    action = {
      title: "Code not found on this device",
      description:
        "Your code isn’t saved in this browser. Open Vouch in the browser you used to join.",
    };
  } else if (joined && checkedIn && status === 0) {
    action = { success: "Checked in. Come back after the window closes to claim." };
  } else if (joined && claimed) {
    action = { success: "Claim complete." };
  } else if (!joined && status === 0) {
    action = {
      title: "Joining is closed",
      description: "You can still see who checks in and how it settles.",
    };
  } else if (joined && status === 2 && !pact.refundAll) {
    action = {
      title: "No claim available",
      description: "This wallet missed check-in.",
    };
  }

  const verifyGuest = () => {
    const bytes = attendanceCodeBytes(guestCode);
    if (!bytes) {
      setGuestCodeError("Enter the guest’s complete 16-character code.");
      return;
    }

    setGuestCodeError(undefined);
    void runTransaction(
      "Verifying guest",
      () =>
        writeContractAsync({
          address: contractAddress,
          abi: vouchAbi,
          functionName: "checkInGuest",
          args: [pactId, bytes],
          chainId: monadTestnet.id,
        }),
      () => setGuestCode(""),
    );
  };

  return (
    <main className="shell page-shell pact-page">
      <div className="pact-heading-row">
        <div>
          <div className="eyebrow">
            <span>#{pactId.toString().padStart(3, "0")}</span> Locked plan
          </div>
          <h1>{pact.title}</h1>
        </div>
        <div className={`phase-badge ${phase.tone}`}>
          <span /> {phase.label}
        </div>
      </div>

      <div className="pact-layout">
        <PactDetails pact={pact} participants={participantRows} now={now} />
        <PactSidebar
          action={action}
          transaction={{ status: txStatus, label: txLabel, hash: txHash, error }}
          attendanceCode={joined && !isCreator && !checkedIn ? attendanceCode : undefined}
          hostVerifier={
            isCreator && checkInOpen
              ? {
                  code: guestCode,
                  error: guestCodeError,
                  onChange: (value) => {
                    setGuestCode(formatAttendanceCode(value));
                    setGuestCodeError(undefined);
                  },
                  onVerify: verifyGuest,
                }
              : undefined
          }
          inviteURL={inviteURL}
          copied={copied}
          onCopy={(value, label) => void copy(value, label)}
          canCancel={canCancel}
          onCancel={() =>
            void runTransaction("Cancelling Vouch", () =>
              writeContractAsync({
                address: contractAddress,
                abi: vouchAbi,
                functionName: "cancelPact",
                args: [pactId],
                chainId: monadTestnet.id,
              }),
            )
          }
        />
      </div>
    </main>
  );
}
