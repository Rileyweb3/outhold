import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createPublicClient, createWalletClient, encodeAbiParameters, encodeFunctionData, encodePacked, http, keccak256, maxUint160, maxUint256, parseEther, parseUnits, zeroAddress, zeroHash, type Abi, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { robinhood } from "viem/chains";

const require = createRequire(import.meta.url);
const art = (p: string) => { const j = require(p); return { abi: j.abi as Abi, bytecode: (j.bytecode.object ?? j.bytecode) as Hex }; };
const core = (n: string) => art(`@uniswap/v4-core/out/${n}.sol/${n}.json`);
const per = (n: string) => art(`@uniswap/v4-periphery/foundry-out/${n}.sol/${n}.json`);
export const A = {
  factory: art("@uniswap/v3-core/artifacts/contracts/UniswapV3Factory.sol/UniswapV3Factory.json"),
  npm: art("@uniswap/v3-periphery/artifacts/contracts/NonfungiblePositionManager.sol/NonfungiblePositionManager.json"),
  router: art("@uniswap/v3-periphery/artifacts/contracts/SwapRouter.sol/SwapRouter.json"),
  pm: core("PoolManager"), swapTest: core("PoolSwapTest"),
  erc20: per("MockERC20"), weth: art("@uniswap/v4-periphery/foundry-out/WETH.sol/WETH.default.json"), posm: per("PositionManager"), view: per("StateView"),
};
// anvil's well-known public test keys
export const user = privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80");
export const trader = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");

export const user4 = privateKeyToAccount("0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a");

export async function startChain(port = 8599) {
  const url = `http://127.0.0.1:${port}`;
  const proc = spawn("node_modules/@foundry-rs/anvil-linux-amd64/bin/anvil", ["--port", String(port), "--chain-id", "4663", "--silent", "--code-size-limit", "100000"], { stdio: "ignore", detached: Boolean(process.env.KEEP_CHAIN) });
  const pub = createPublicClient({ chain: robinhood, transport: http(url), pollingInterval: 20, cacheTime: 0 });
  for (let i = 0; i < 100; i++) { try { await pub.getChainId(); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  const w = (account: typeof user) => createWalletClient({ account, chain: robinhood, transport: http(url) });
  const wallets = { user: w(user), trader: w(trader), user4: w(user4) };
  const deploy = async (a: { abi: Abi; bytecode: Hex }, args: unknown[] = []) => {
    const hash = await wallets.trader.deployContract({ ...a, args, gas: 29_000_000n } as never);
    return (await pub.waitForTransactionReceipt({ hash })).contractAddress!;
  };
  const send = async (who: "user" | "trader" | "user4", address: Address, abi: Abi, functionName: string, args: unknown[], value = 0n) => {
    const { request } = await pub.simulateContract({ account: wallets[who].account, address, abi, functionName, args, value } as never);
    const r = await pub.waitForTransactionReceipt({ hash: await wallets[who].writeContract(request as never) });
    if (r.status !== "success") throw new Error(functionName + " failed");
    return r;
  };
  const read = (address: Address, abi: Abi, functionName: string, args: unknown[] = []) => pub.readContract({ address, abi, functionName, args } as never) as Promise<never>;
  return { url, proc, pub, wallets, deploy, send, read };
}
export { createPublicClient, encodeAbiParameters, encodeFunctionData, encodePacked, keccak256, maxUint160, maxUint256, parseEther, parseUnits, zeroAddress, zeroHash };
