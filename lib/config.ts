import type { Address } from "viem";

type Config = {
  wethUsdgPool: Address;
  weth: Address;
  usdg: Address;
  v3Factory: Address;
  v3Manager: Address;
  v4PoolManager: Address;
  v4Manager: Address;
  v4StateView: Address;
};

// Robinhood Chain (4663). Uniswap addresses match @uniswap/sdk-core.
const MAINNET: Config = {
  weth: "0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73",
  usdg: "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168",
  wethUsdgPool: "0x69BfaF19C9f377BB306a89aEd9F6B07e2c1a8d9a",
  v3Factory: "0x1f7d7550b1b028f7571e69a784071f0205fd2efa",
  v3Manager: "0x73991a25c818bf1f1128deaab1492d45638de0d3",
  v4PoolManager: "0x8366a39cc670b4001a1121b8f6a443a643e40951",
  v4Manager: "0x58daec3116aae6d93017baaea7749052e8a04fa7",
  v4StateView: "0xf3334192d15450cdd385c8b70e03f9a6bd9e673b",
};

// Tests run against a local chain with the same Uniswap contracts.
const local = process.env.OUTHOLD_LOCAL_CONFIG;
export const isLocal = Boolean(local);
export const config: Config = local ? { ...MAINNET, ...JSON.parse(local) } : MAINNET;

const PUBLIC_RPC = "https://rpc.mainnet.chain.robinhood.com";
/** Contract reads. Must be an archive endpoint for v4 history. */
export const rpcUrl = process.env.RPC_URL || PUBLIC_RPC;
/** Event searches. The public endpoint limits by result count, not block range. */
export const logsRpcUrl = process.env.LOGS_RPC_URL || PUBLIC_RPC;

export const MAX_POSITIONS = 25;
