## Deploy to Ganache (7545)

1. Start Ganache and confirm RPC `http://127.0.0.1:7545`.
2. In this folder, run:

```
npm install
npx hardhat compile
npx hardhat run scripts/deploy.js --network ganache
```

3. Copy the deployed address printed to the console into:
	- `backend/abi/contract-address.txt`
	- or set `CONTRACT_ADDRESS` in `backend/.env`.

4. Copy the contract ABI JSON (from `contracts/artifacts/contracts/Booking.sol/BookingContract.json`) into `backend/abi/BookingABI.json`.

5. Set `RPC_URL=http://127.0.0.1:7545` and `PRIVATE_KEY=<one Ganache account private key>` in `backend/.env`.

6. Restart the backend and confirm it logs the signer, RPC and contract address.

# Contracts (Hardhat)
Instructions:
1. Install dev dependencies: `npm install`
2. Start Ganache (or Hardhat node) at http://127.0.0.1:8545
3. Compile: `npm run compile`
4. Deploy: `npm run deploy-local`
After deploy, copy the generated ABI and contract address into backend/abi/
