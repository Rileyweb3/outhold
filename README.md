# Outhold

Are you beating holding? Paste a wallet and see whether your Robinhood Chain liquidity (Uniswap v3 and v4) beats just holding the tokens.

## Run it

    npm install
    cp .env.example .env.local   # add your Alchemy Robinhood Chain URL as RPC_URL
    npm run dev

`npm test` checks the numbers against real Uniswap contracts on a local chain.
