export interface ChainConfig {
  id: string;
  name: string;
  chainId: number;
  symbol: string;
  rpcUrl: string;
  explorerUrl: string;
}

function envOr(key: string, fallback: string): string {
  const value = process.env[key];
  return value && value.trim() !== "" ? value.trim() : fallback;
}

export const CHAINS: ChainConfig[] = [
  {
    id: "ethereum",
    name: "Ethereum",
    chainId: 1,
    symbol: "ETH",
    rpcUrl: envOr("ETHEREUM_RPC_URL", "https://ethereum-rpc.publicnode.com"),
    explorerUrl: "https://eth.blockscout.com",
  },
  {
    id: "base",
    name: "Base",
    chainId: 8453,
    symbol: "ETH",
    rpcUrl: envOr("BASE_RPC_URL", "https://mainnet.base.org"),
    explorerUrl: "https://basescan.org",
  },
  {
    id: "arbitrum",
    name: "Arbitrum",
    chainId: 42161,
    symbol: "ETH",
    rpcUrl: envOr("ARBITRUM_RPC_URL", "https://arb1.arbitrum.io/rpc"),
    explorerUrl: "https://arbiscan.io",
  },
  {
    id: "bnb",
    name: "BNB Chain",
    chainId: 56,
    symbol: "BNB",
    rpcUrl: envOr("BNB_RPC_URL", "https://bsc-dataseed.bnbchain.org"),
    explorerUrl: "https://bscscan.com",
  },
  {
    id: "polygon",
    name: "Polygon",
    chainId: 137,
    symbol: "POL",
    rpcUrl: envOr("POLYGON_RPC_URL", "https://polygon-rpc.com"),
    explorerUrl: "https://polygonscan.com",
  },
];

export function getChain(id: string): ChainConfig | undefined {
  return CHAINS.find((chain) => chain.id === id);
}

export function isValidAddress(address: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(address.trim());
}

export function shortenAddress(address: string): string {
  if (address.length < 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
