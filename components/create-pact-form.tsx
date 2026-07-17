"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, CalendarClock, ExternalLink, Info, LockKeyhole, Users } from "lucide-react";
import { parseEther, parseEventLogs } from "viem";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { vouchAbi, vouchAddress } from "@/lib/contract";
import { monadTestnet } from "@/lib/chain";
import { transactionError } from "@/lib/errors";

type FormState = {
  title: string;
  eventURI: string;
  joinDeadline: string;
  eventTime: string;
  checkInDeadline: string;
  stake: string;
  maxParticipants: string;
};

const initialForm: FormState = {
  title: "",
  eventURI: "",
  joinDeadline: "",
  eventTime: "",
  checkInDeadline: "",
  stake: "",
  maxParticipants: "6",
};

const participantLimits = Array.from({ length: 9 }, (_, index) => index + 2);

function timestamp(value: string) {
  const milliseconds = new Date(value).getTime();
  return Number.isNaN(milliseconds) ? undefined : BigInt(Math.floor(milliseconds / 1000));
}

function dateTimeInputValue(date: Date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function timingPreset(preset: "quick" | "tomorrow") {
  const now = new Date();

  if (preset === "quick") {
    return {
      joinDeadline: dateTimeInputValue(new Date(now.getTime() + 2 * 60_000)),
      eventTime: dateTimeInputValue(new Date(now.getTime() + 3 * 60_000)),
      checkInDeadline: dateTimeInputValue(new Date(now.getTime() + 5 * 60_000)),
    };
  }

  const event = new Date(now);
  event.setDate(event.getDate() + 1);
  event.setHours(19, 0, 0, 0);

  return {
    joinDeadline: dateTimeInputValue(new Date(event.getTime() - 2 * 60 * 60_000)),
    eventTime: dateTimeInputValue(event),
    checkInDeadline: dateTimeInputValue(new Date(event.getTime() + 3 * 60 * 60_000)),
  };
}

export function CreatePactForm() {
  const router = useRouter();
  const publicClient = usePublicClient();
  const { address, chainId, isConnected } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const [form, setForm] = useState<FormState>(initialForm);
  const [status, setStatus] = useState<"idle" | "wallet" | "chain">("idle");
  const [error, setError] = useState<string>();

  const update = (field: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const applyTimingPreset = (preset: "quick" | "tomorrow") => {
    setForm((current) => ({ ...current, ...timingPreset(preset) }));
    setError(undefined);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);

    if (!vouchAddress) {
      setError("The contract address has not been configured yet.");
      return;
    }
    if (!isConnected || !address) {
      setError("Connect your wallet before starting a Vouch.");
      return;
    }
    if (chainId !== monadTestnet.id) {
      setError("Switch your wallet to Monad Testnet first.");
      return;
    }
    if (!publicClient) {
      setError("Cannot connect to Monad Testnet.");
      return;
    }

    const stake = parseEther(form.stake);
    if (stake === 0n) {
      setError("Deposit must be greater than zero.");
      return;
    }

    const join = timestamp(form.joinDeadline);
    const eventAt = timestamp(form.eventTime);
    const checkIn = timestamp(form.checkInDeadline);
    const now = BigInt(Math.floor(Date.now() / 1000));

    if (join === undefined || eventAt === undefined || checkIn === undefined) {
      setError("Choose valid dates, or use one of the date presets.");
      return;
    }
    if (join <= now) {
      setError("The join deadline has passed. Choose the quick-test preset again or select a later time.");
      return;
    }
    if (eventAt <= join) {
      setError("The event must start after the join deadline.");
      return;
    }
    if (checkIn <= eventAt) {
      setError("Check-in must close after the event starts.");
      return;
    }

    try {
      setStatus("wallet");

      const hash = await writeContractAsync({
        address: vouchAddress,
        abi: vouchAbi,
        functionName: "createPact",
        args: [
          form.title.trim(),
          form.eventURI.trim(),
          join,
          eventAt,
          checkIn,
          Number(form.maxParticipants),
        ],
        value: stake,
        chainId: monadTestnet.id,
      });
      setStatus("chain");
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        throw new Error("The create transaction reverted.");
      }
      const created = parseEventLogs({
        abi: vouchAbi,
        eventName: "PactCreated",
        logs: receipt.logs,
      });
      const pactId = created[0]?.args.pactId;

      if (pactId === undefined) throw new Error("The Vouch was created, but its ID could not be read.");

      router.push(`/pact/${pactId}`);
    } catch (caught) {
      setStatus("idle");
      setError(transactionError(caught));
    }
  };

  if (!vouchAddress) {
    return (
      <section className="setup-card">
        <div className="setup-icon">
          <LockKeyhole />
        </div>
        <div>
          <span className="card-kicker">Contract not configured</span>
          <h2>Deploy the contract to start a Vouch.</h2>
          <p>
            Set <code>NEXT_PUBLIC_ATTENDANCE_BOND_ADDRESS</code> to the deployed address.
          </p>
        </div>
      </section>
    );
  }

  const submitLabel = {
    idle: "Start this Vouch",
    wallet: "Confirm in wallet…",
    chain: "Starting your Vouch…",
  }[status];

  return (
    <form className="pact-form" onSubmit={submit}>
      <section className="form-section">
        <div className="form-section-number">01</div>
        <div className="form-section-body">
          <div className="form-section-heading">
            <div>
              <h2>The plan</h2>
              <p>Link to the event page you already use.</p>
            </div>
            <CalendarClock />
          </div>
          <label className="field field-wide">
            <span>Plan name</span>
            <input
              value={form.title}
              onChange={(event) => update("title", event.target.value)}
              placeholder="Friday dinner"
              maxLength={80}
              required
            />
          </label>
          <label className="field field-wide">
            <span>
              Event link <small>optional</small>
            </span>
            <div className="input-icon-wrap">
              <ExternalLink size={17} />
              <input
                type="url"
                value={form.eventURI}
                onChange={(event) => update("eventURI", event.target.value)}
                placeholder="https://vouch.example/friday-dinner"
                maxLength={256}
              />
            </div>
          </label>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-number">02</div>
        <div className="form-section-body">
          <div className="form-section-heading">
            <div>
              <h2>The timing</h2>
              <p>Pick a shortcut or choose your own times. Everything uses your current timezone.</p>
            </div>
            <CalendarClock />
          </div>
          <div className="timing-presets" aria-label="Date shortcuts">
            <span>Date shortcuts</span>
            <button type="button" onClick={() => applyTimingPreset("quick")}>
              <strong>Quick test</strong>
              <small>Join 2m · starts 3m · closes 5m</small>
            </button>
            <button type="button" onClick={() => applyTimingPreset("tomorrow")}>
              <strong>Tomorrow evening</strong>
              <small>Join 5 PM · starts 7 PM · closes 10 PM</small>
            </button>
          </div>
          <div className="field-grid three">
            <label className="field">
              <span>Join deadline <small>join before this</small></span>
              <input
                type="datetime-local"
                value={form.joinDeadline}
                onChange={(event) => update("joinDeadline", event.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Event starts</span>
              <input
                type="datetime-local"
                value={form.eventTime}
                onChange={(event) => update("eventTime", event.target.value)}
                min={form.joinDeadline || undefined}
                required
              />
            </label>
            <label className="field">
              <span>Check-in closes <small>after event starts</small></span>
              <input
                type="datetime-local"
                value={form.checkInDeadline}
                onChange={(event) => update("checkInDeadline", event.target.value)}
                min={form.eventTime || undefined}
                required
              />
            </label>
          </div>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-number">03</div>
        <div className="form-section-body">
          <div className="form-section-heading">
            <div>
              <h2>The commitment</h2>
              <p>You put down the same deposit as everyone else.</p>
            </div>
            <Users />
          </div>
          <div className="field-grid two">
            <label className="field">
              <span>Deposit per person</span>
              <div className="suffix-input">
                <input
                  inputMode="decimal"
                  value={form.stake}
                  onChange={(event) => update("stake", event.target.value)}
                  placeholder="1"
                  pattern="^(?=.*[1-9])(?:0|[1-9]\d*)(?:\.\d{1,18})?$"
                  required
                />
                <strong>MON</strong>
              </div>
            </label>
            <label className="field">
              <span>People limit</span>
              <select
                value={form.maxParticipants}
                onChange={(event) => update("maxParticipants", event.target.value)}
              >
                {participantLimits.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="info-strip">
            <Info size={17} /> If no guest checks in, everyone can claim a full refund.
          </div>
        </div>
      </section>

      {error && <div className="form-error" role="alert">{error}</div>}

      <div className="form-submit-row">
        <div>
          <strong>{form.stake || "0"} MON due now</strong>
          <span>Your refundable host deposit</span>
        </div>
        <button className="button button-primary button-large" type="submit" disabled={status !== "idle"}>
          {submitLabel}
          {status === "idle" && <ArrowRight size={19} />}
        </button>
      </div>
    </form>
  );
}
