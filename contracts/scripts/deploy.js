const fs = require('fs');
const path = require('path');

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with the account:", deployer.address);

  const Booking = await ethers.getContractFactory("BookingContract");
  const booking = await Booking.deploy();
  await booking.waitForDeployment();

  const address = await booking.getAddress();
  console.log("Booking contract deployed to:", address);

  // Write address to backend
  try {
    const addrPath = path.resolve(__dirname, '../../backend/abi/contract-address.txt');
    fs.mkdirSync(path.dirname(addrPath), { recursive: true });
    fs.writeFileSync(addrPath, address, 'utf8');
    console.log('Wrote address to', addrPath);
  } catch (e) {
    console.warn('Could not write address to backend/abi:', e.message);
  }

  // Copy ABI to backend
  try {
    const artifactPath = path.resolve(__dirname, '../artifacts/contracts/Booking.sol/BookingContract.json');
    const abiPath = path.resolve(__dirname, '../../backend/abi/BookingABI.json');
    const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
    fs.writeFileSync(abiPath, JSON.stringify(artifact.abi, null, 2), 'utf8');
    console.log('Wrote ABI to', abiPath);
  } catch (e) {
    console.warn('Could not copy ABI to backend/abi:', e.message);
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
