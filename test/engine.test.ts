import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { after, before, test } from "node:test";
import type { Address, Hex } from "viem";
import { A, encodeAbiParameters, encodeFunctionData, encodePacked, keccak256, maxUint160, maxUint256, parseEther, parseUnits, startChain, trader, user, user4, zeroAddress, zeroHash } from "./chain";
import type { checkWallet as Check } from "../lib/check";

const PERMIT2: Address = "0x000000000022D473030F116dDEE9F6B43aC78BA3";
const MAX128 = 2n ** 128n - 1n;
const bigSqrt = (n: bigint) => { let x = n, y = (x + 1n) / 2n; while (y < x) { x = y; y = (x + n / x) / 2n; } return x; };
const sqrtX96 = (amount1: bigint, amount0: bigint) => bigSqrt((amount1 << 192n) / amount0);
const near = (a: number, b: number, tolerance: number, what: string) => assert.ok(Math.abs(a - b) <= tolerance, `${what}: got ${a}, expected ${b}`);

let c: Awaited<ReturnType<typeof startChain>>;
let checkWallet: typeof Check;
let usdg: Address, weth: Address, npm: Address, router: Address, pool3: Address, pm: Address, posm: Address, view: Address, swapper: Address;
let wethFirst: boolean;
const deadline = 10n ** 12n;
const [USD, ETH] = [(n: number) => parseUnits(String(n), 6), (n: number) => parseEther(String(n))];
type Who = "user" | "trader" | "user4";
const pair = <T,>(w: T, u: T): [T, T] => (wethFirst ? [w, u] : [u, w]);

const swap3 = (sellEth: boolean, amount: bigint) => c.send("trader", router, A.router.abi, "exactInputSingle", [{ tokenIn: sellEth ? weth : usdg, tokenOut: sellEth ? usdg : weth, fee: 500, recipient: trader.address, deadline, amountIn: amount, amountOutMinimum: 0n, sqrtPriceLimitX96: 0n }]);
const open3 = async (who: Who, below: number, above: number, w: bigint, u: bigint) => {
  const [, tick] = (await c.read(pool3, (await import("../lib/abis")).v3PoolAbi, "slot0")) as unknown as [bigint, number];
  const base = Math.floor(tick / 10) * 10;
  const [amount0Desired, amount1Desired] = pair(w, u);
  const [token0, token1] = pair(weth, usdg);
  const r = await c.send(who, npm, A.npm.abi, "mint", [{ token0, token1, fee: 500, tickLower: base + below, tickUpper: base + above, amount0Desired, amount1Desired, amount0Min: 0n, amount1Min: 0n, recipient: c.wallets[who].account.address, deadline }]);
  const t = r.logs.find((l) => l.address.toLowerCase() === npm.toLowerCase() && l.topics.length === 4)!;
  return BigInt(t.topics[3]!);
};
const multi = (who: Who, calls: [string, unknown[]][]) => c.send(who, npm, A.npm.abi, "multicall", [calls.map(([functionName, args]) => encodeFunctionData({ abi: A.npm.abi, functionName, args }))]);
const balances = async (a: Address) => ({ usdg: (await c.read(usdg, A.erc20.abi, "balanceOf", [a])) as bigint, weth: (await c.read(weth, A.erc20.abi, "balanceOf", [a])) as bigint, eth: await c.pub.getBalance({ address: a, blockTag: "latest" }) });
const gasOf = (r: { gasUsed: bigint; effectiveGasPrice: bigint }) => r.gasUsed * r.effectiveGasPrice;
const price = async () => { const { v3PoolAbi } = await import("../lib/abis"); const { priceFromSqrt } = await import("../lib/math"); const [s] = (await c.read(pool3, v3PoolAbi, "slot0")) as unknown as [bigint]; return wethFirst ? priceFromSqrt(s, 18, 6) : 1 / priceFromSqrt(s, 6, 18); };
/** What the wallet really gained or lost, in dollars, from its own balances. */
const change = (a: Awaited<ReturnType<typeof balances>>, b: typeof a, p: number, addBackGas: bigint) => Number(b.usdg - a.usdg) / 1e6 + (Number(b.weth - a.weth + b.eth - a.eth + addBackGas) / 1e18) * p;

before(async () => {
  c = await startChain();
  const src = readFileSync("node_modules/@uniswap/v4-periphery/lib/permit2/test/utils/DeployPermit2.sol", "utf8");
  await c.pub.request({ method: "anvil_setCode" as never, params: [PERMIT2, ("0x" + [...src.matchAll(/hex"([0-9a-f]+)"/gi)].map((m) => m[1]).join("")) as Hex] as never });
  usdg = await c.deploy(A.erc20, ["Global Dollar", "USDG", 6]);
  weth = await c.deploy(A.weth);
  wethFirst = weth.toLowerCase() < usdg.toLowerCase();
  const factory = await c.deploy(A.factory);
  npm = await c.deploy(A.npm, [factory, weth, zeroAddress]);
  router = await c.deploy(A.router, [factory, weth]);
  pm = await c.deploy(A.pm, [trader.address]);
  posm = await c.deploy(A.posm, [pm, PERMIT2, 300000n, zeroAddress, weth]);
  view = await c.deploy(A.view, [pm]);
  swapper = await c.deploy(A.swapTest, [pm]);
  for (const who of ["user", "trader", "user4"] as Who[]) {
    const me = c.wallets[who].account.address;
    await c.send("trader", usdg, A.erc20.abi, "mint", [me, USD(20_000_000)]);
    await c.send(who, weth, A.weth.abi, "deposit", [], ETH(3000));
    for (const t of [usdg, weth]) for (const s of [npm, router, swapper, PERMIT2]) await c.send(who, t, A.erc20.abi, "approve", [s, maxUint256]);
    const permitAbi = [{ type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "t", type: "address" }, { name: "s", type: "address" }, { name: "a", type: "uint160" }, { name: "e", type: "uint48" }], outputs: [] }] as const;
    await c.send(who, PERMIT2, permitAbi as never, "approve", [usdg, posm, maxUint160, 2 ** 47]);
  }
  const [token0, token1] = pair(weth, usdg);
  const [a0, a1] = pair(ETH(1), USD(2000));
  await c.send("trader", npm, A.npm.abi, "createAndInitializePoolIfNecessary", [token0, token1, 500, sqrtX96(a1, a0)]);
  pool3 = (await c.read(factory, A.factory.abi, "getPool", [token0, token1, 500])) as unknown as Address;
  await open3("trader", -20000, 20000, ETH(500), USD(1_000_000));
  process.env.RPC_URL = process.env.LOGS_RPC_URL = c.url;
  process.env.OUTHOLD_LOCAL_CONFIG = JSON.stringify({ usdg, weth, wethUsdgPool: pool3, v3Factory: factory, v3Manager: npm, v4PoolManager: pm, v4Manager: posm, v4StateView: view });
  ({ checkWallet } = await import("../lib/check"));
}, { timeout: 120_000 });
after(async () => {
  // KEEP_CHAIN=1 leaves the test chain running so the website can be tried against it.
  if (process.env.KEEP_CHAIN) {
    await open3("user4", -1500, 1500, ETH(4), USD(30_000));
    for (let i = 0; i < 6; i++) { await swap3(true, ETH(60)); await swap3(false, USD(150_000)); }
    writeFileSync("/tmp/outhold-local.json", process.env.OUTHOLD_LOCAL_CONFIG!); c.proc.unref(); process.exit(0);
  }
  c?.proc.kill();
});

test("a wallet with no positions returns an empty report", async () => {
  const r = await checkWallet("0x000000000000000000000000000000000000bEEF");
  assert.equal(r.totalFound, 0);
  assert.equal(r.total, null);
});

test("v3: the report matches what the wallet really gets back", async () => {
  const start = await balances(user.address);
  const id = await open3("user", -600, 600, ETH(10), USD(20_000));
  await swap3(true, ETH(20)); await swap3(false, USD(55_000)); await swap3(true, ETH(12));
  await c.send("user", npm, A.npm.abi, "collect", [{ tokenId: id, recipient: user.address, amount0Max: MAX128, amount1Max: MAX128 }]);
  const [amount0Desired, amount1Desired] = pair(ETH(3), USD(6000));
  await c.send("user", npm, A.npm.abi, "increaseLiquidity", [{ tokenId: id, amount0Desired, amount1Desired, amount0Min: 0n, amount1Min: 0n, deadline }]);
  await swap3(false, USD(80_000)); await swap3(true, ETH(15));
  const liq = async () => ((await c.read(npm, A.npm.abi, "positions", [id])) as unknown as bigint[])[7];
  await multi("user", [["decreaseLiquidity", [{ tokenId: id, liquidity: (await liq()) / 3n, amount0Min: 0n, amount1Min: 0n, deadline }]], ["collect", [{ tokenId: id, recipient: user.address, amount0Max: MAX128, amount1Max: MAX128 }]]]);
  await swap3(false, USD(60_000)); await swap3(true, ETH(5));

  const open = await checkWallet(user.address);
  const exit = await multi("user", [["decreaseLiquidity", [{ tokenId: id, liquidity: await liq(), amount0Min: 0n, amount1Min: 0n, deadline }]], ["collect", [{ tokenId: id, recipient: user.address, amount0Max: MAX128, amount1Max: MAX128 }]], ["burn", [id]]]);
  const p = await price();
  const end = await balances(user.address);
  assert.ok(open.total!.fees > 10, "earned real fees");
  near(open.total!.net, change(start, end, p, gasOf(exit)), 0.01, "open position");
  const closed = await checkWallet(user.address);
  assert.equal(closed.positions[0].status, "closed");
  near(closed.total!.net, change(start, end, p, 0n), 0.01, "closed and burned position");
  near(closed.total!.held + closed.total!.priceEffect + closed.total!.fees - closed.total!.gas, closed.total!.have, 1e-6, "lines add up");
  console.log("v3 net", closed.total!.net.toFixed(4), "wallet", change(start, end, p, 0n).toFixed(4), "fees", closed.total!.fees.toFixed(2));
});

test("v3: holding still counts after a big price move, and out of range is spotted", async () => {
  const start = await balances(user.address);
  const id = await open3("user", -100, 100, ETH(5), USD(10_000));
  await swap3(false, USD(400_000));
  const r = await checkWallet(user.address);
  const mine = r.positions.find((x) => x.id === String(id))!;
  assert.equal(mine.status, "out of range");
  assert.ok(mine.result!.net < 0, "a sharp move should lose to holding");
  const liquidity = ((await c.read(npm, A.npm.abi, "positions", [id])) as unknown as bigint[])[7];
  const exit = await multi("user", [["decreaseLiquidity", [{ tokenId: id, liquidity, amount0Min: 0n, amount1Min: 0n, deadline }]], ["collect", [{ tokenId: id, recipient: user.address, amount0Max: MAX128, amount1Max: MAX128 }]]]);
  near(mine.result!.net, change(start, await balances(user.address), await price(), gasOf(exit)), 0.01, "out of range position");
});

test("a position sent to someone else is listed but not counted", async () => {
  const id = await open3("user", -600, 600, ETH(1), USD(2000));
  const before = (await checkWallet(user.address)).total!.held;
  await c.send("user", npm, A.npm.abi, "transferFrom", [user.address, "0x00000000000000000000000000000000000000aa", id]);
  const r = await checkWallet(user.address);
  assert.equal(r.positions.find((x) => x.id === String(id))!.status, "moved");
  assert.ok(r.total!.held < before);
});

test("v4: the report matches what the wallet really gets back", async () => {
  const key = { currency0: zeroAddress, currency1: usdg, fee: 500, tickSpacing: 10, hooks: zeroAddress } as const;
  const keyType = [{ type: "tuple", components: [{ name: "currency0", type: "address" }, { name: "currency1", type: "address" }, { name: "fee", type: "uint24" }, { name: "tickSpacing", type: "int24" }, { name: "hooks", type: "address" }] }] as const;
  const poolId = keccak256(encodeAbiParameters(keyType, [key]));
  const { sqrtPriceAtTick, amountsForLiquidity } = await import("../lib/math");
  const eth = await price();
  await c.send("trader", pm, A.pm.abi, "initialize", [key, sqrtX96(USD(Math.round(eth)), ETH(1))]);
  const slot = async () => (await c.read(view, A.view.abi, "getSlot0", [poolId])) as unknown as [bigint, number];
  const run = (who: Who, actions: number[], params: Hex[], value = 0n) => c.send(who, posm, A.posm.abi, "modifyLiquidities", [encodeAbiParameters([{ type: "bytes" }, { type: "bytes[]" }], [encodePacked(actions.map(() => "uint8" as const), actions), params]), deadline], value);
  const settle = encodeAbiParameters([{ type: "address" }, { type: "address" }], [zeroAddress, usdg]);
  const sweep = (to: Address) => encodeAbiParameters([{ type: "address" }, { type: "address" }], [zeroAddress, to]);
  const take = (to: Address) => encodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "address" }], [zeroAddress, usdg, to]);
  const amount = [{ type: "uint256" }, { type: "uint256" }, { type: "uint128" }, { type: "uint128" }, { type: "bytes" }] as const;
  const mint = async (who: Who, spread: number, liquidity: bigint) => {
    const [, tick] = await slot();
    const base = Math.floor(tick / 10) * 10;
    const me = c.wallets[who].account.address;
    const id = (await c.read(posm, A.posm.abi, "nextTokenId")) as unknown as bigint;
    const p = encodeAbiParameters([keyType[0], { type: "int24" }, { type: "int24" }, { type: "uint256" }, { type: "uint128" }, { type: "uint128" }, { type: "address" }, { type: "bytes" }], [key, base - spread, base + spread, liquidity, MAX128, MAX128, me, "0x"]);
    await run(who, [0x02, 0x0d, 0x14], [p, settle, sweep(me)], ETH(900));
    return id;
  };
  const swap = (sellEth: boolean, n: bigint) => c.send("trader", swapper, A.swapTest.abi, "swap", [key, { zeroForOne: sellEth, amountSpecified: -n, sqrtPriceLimitX96: sellEth ? sqrtPriceAtTick(-887270) : sqrtPriceAtTick(887270) }, { takeClaims: false, settleUsingBurn: false }, "0x"], sellEth ? n : 0n);
  await mint("trader", 20000, 5n * 10n ** 16n);

  const start = await balances(user4.address);
  const L = 3n * 10n ** 16n;
  const id = await mint("user4", 500, L);
  const me = user4.address;
  await swap(true, ETH(30)); await swap(false, USD(90_000));
  // claim fees only
  await run("user4", [0x01, 0x11], [encodeAbiParameters(amount, [id, 0n, 0n, 0n, "0x"]), take(me)]);
  await swap(true, ETH(18));
  await run("user4", [0x00, 0x12, 0x12, 0x14], [encodeAbiParameters(amount, [id, L / 4n, MAX128, MAX128, "0x"]), encodeAbiParameters([{ type: "address" }], [zeroAddress]), encodeAbiParameters([{ type: "address" }], [usdg]), sweep(me)], ETH(100));
  await swap(false, USD(40_000));
  await run("user4", [0x01, 0x11], [encodeAbiParameters(amount, [id, L / 2n, 0n, 0n, "0x"]), take(me)]);
  await swap(true, ETH(9)); await swap(false, USD(12_000));

  const open = await checkWallet(me);
  assert.equal(open.positions[0].problem, undefined);
  // ETH is priced from the v3 pool; USDG is always one dollar.
  const p = await price();
  const exit = await run("user4", [0x03, 0x11], [encodeAbiParameters([{ type: "uint256" }, { type: "uint128" }, { type: "uint128" }, { type: "bytes" }], [id, 0n, 0n, "0x"]), take(me)]);
  const end = await balances(me);
  assert.ok(open.total!.fees > 10, "earned real fees");
  near(open.total!.net, change(start, end, p, gasOf(exit)), 0.01, "open position");
  const closed = await checkWallet(me);
  assert.equal(closed.positions[0].status, "closed");
  near(closed.total!.net, change(start, end, p, 0n), 0.01, "closed and burned position");
  assert.ok(amountsForLiquidity(1n, (await slot())[0], -10, 10));
  console.log("v4 net", closed.total!.net.toFixed(4), "wallet", change(start, end, p, 0n).toFixed(4), "fees", closed.total!.fees.toFixed(2));
});

test("maths: the blueprint example and a real Robinhood Chain position", async () => {
  const { compareWithHolding, amountsForLiquidity, sqrtPriceAtTick } = await import("../lib/math");
  const r = compareWithHolding({ deposited: [25n * 10n ** 16n, 500_000_000n], withdrawn: [0n, 0n], inPool: [227272727272727272n, 550_000_000n], fees: [0n, 22_000_000n], gasUsd: 1 }, { usd0: 2420, usd1: 1, dec0: 18, dec1: 6 });
  near(r.held, 1105, 0.01, "held"); near(r.net, 16, 0.01, "net"); near(r.pct!, 1.448, 0.001, "pct");
  // Position 1861741 (USDG/META), read from the public explorer: amounts must agree with one shared price.
  const L = 0x084924917d7f28fcn, a0 = 0xdc9aac5cfn, a1 = 0xa8cf1ecd94e4f0556n;
  let lo = sqrtPriceAtTick(210310), hi = sqrtPriceAtTick(210560);
  while (hi - lo > 1n) { const m = (lo + hi) / 2n; if (amountsForLiquidity(L, m, 210310, 210560)[1] < a1) lo = m; else hi = m; }
  const [x0] = amountsForLiquidity(L, hi, 210310, 210560);
  assert.ok(x0 - a0 <= 1n && a0 - x0 <= 1n, `token0 ${x0} vs ${a0}`);
});
