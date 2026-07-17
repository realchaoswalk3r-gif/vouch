"use client";

import { Wallet } from "lucide-react";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { MONAD_FAUCET_URL, monadTestnet } from "@/lib/chain";
import { shortAddress } from "@/lib/format";

export function WalletButton() {
  const { address, chainId, isConnected } = useAccount();
  const { connectors, connect, error: connectionError, isPending: isConnecting } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const rabbyConnector = connectors.find((connector) => connector.id === "rabby");

  if (!isConnected || !address) {
    return (
      <div className="wallet-connect">
        <button
          className="button button-dark button-small"
          onClick={() => rabbyConnector && connect({ connector: rabbyConnector })}
          disabled={isConnecting || !rabbyConnector}
        >
          <Wallet size={16} />
          {isConnecting ? "Connecting…" : "Connect Rabby"}
        </button>
        {connectionError && (
          <p className="wallet-connect-error" role="alert">
            Rabby was not detected. Open Vouch in Chrome or Brave with the Rabby extension enabled.
          </p>
        )}
      </div>
    );
  }

  if (chainId !== monadTestnet.id) {
    return (
      <button
        className="button button-danger button-small"
        onClick={() => switchChain({ chainId: monadTestnet.id })}
        disabled={isSwitching}
      >
        {isSwitching ? "Switching…" : "Switch to Monad"}
      </button>
    );
  }

  return (
    <div className="wallet-cluster">
      <a className="network-pill" href={MONAD_FAUCET_URL} target="_blank" rel="noreferrer">
        <span /> Testnet
      </a>
      <button className="button button-ghost button-small" onClick={() => disconnect()}>
        {shortAddress(address)}
      </button>
    </div>
  );
}
