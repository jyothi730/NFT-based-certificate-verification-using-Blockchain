import "@nomicfoundation/hardhat-ethers";
import dotenv from "dotenv";
import path from "path";

dotenv.config();

export default {
  paths: {
    sources: "./contracts",
    tests: "./hardhat-tests",
    cache: "./cache",
    artifacts: "./artifacts"
  },
  solidity: {
    compilers: [
      {
        version: "0.8.34",
        settings: {
          viaIR: true,
          optimizer: {
            enabled: true,
            runs: 200
          }
        }
      }
    ]
  },
  networks: {
    sepolia: {
      type: "http",
      url: process.env.CHAIN_RPC_URL || "https://rpc.sepolia.org",
      accounts: process.env.WALLET_PRIVATE_KEY ? [process.env.WALLET_PRIVATE_KEY] : []
    }
  }
};
