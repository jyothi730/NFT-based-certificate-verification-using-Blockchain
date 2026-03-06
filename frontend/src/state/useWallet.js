import { create } from 'zustand'
import { ethers } from 'ethers'

const SEPOLIA_RPC_URLS = [
  'https://eth-sepolia.g.alchemy.com/v2/axC5cNwC9XCIxYFV1dEch',
  'https://rpc.sepolia.org',
  'https://eth-sepolia.public.blastapi.io'
]

const useWallet = create((set, get) => ({
  // Wallet state
  isConnected: false,
  address: null,
  chainId: null,
  balance: null,
  isConnecting: false,
  error: null,

  // Actions
  connectWallet: async () => {
    set({ isConnecting: true, error: null })
    
    try {
      // Check if MetaMask is installed
      if (!window.ethereum) {
        throw new Error('MetaMask is not installed. Please install MetaMask to continue.')
      }

      // Request account access
      const accounts = await window.ethereum.request({
        method: 'eth_requestAccounts'
      })

      if (accounts.length === 0) {
        throw new Error('No accounts found')
      }

      const address = accounts[0]
      
      // Get chain ID
      const chainId = await window.ethereum.request({
        method: 'eth_chainId'
      })

      // Get balance (don't fail full connection if RPC is temporarily unstable)
      let parsedBalance = null
      try {
        const balance = await window.ethereum.request({
          method: 'eth_getBalance',
          params: [address, 'latest']
        })
        parsedBalance = parseInt(balance, 16) / Math.pow(10, 18)
      } catch (balanceError) {
        console.warn('Balance fetch failed during wallet connect:', balanceError?.message || balanceError)
      }

      set({
        isConnected: true,
        address,
        chainId: parseInt(chainId, 16),
        balance: parsedBalance,
        isConnecting: false,
        error: null
      })

      get().setupEventListeners()
      return { address, chainId: parseInt(chainId, 16) }
    } catch (error) {
      console.error('Error connecting wallet:', error)
      set({
        isConnected: false,
        address: null,
        chainId: null,
        balance: null,
        isConnecting: false,
        error: error.message
      })
      throw error
    }
  },

  disconnectWallet: () => {
    set({
      isConnected: false,
      address: null,
      chainId: null,
      balance: null,
      error: null
    })
  },

  switchToSepolia: async () => {
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0xaa36a7' }], // Sepolia 11155111
      })
    } catch (switchError) {
      // This error code indicates that the chain has not been added to MetaMask
      if (switchError.code === 4902) {
        try {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: '0xaa36a7', // 11155111 in hex
                chainName: 'Sepolia',
                rpcUrls: SEPOLIA_RPC_URLS,
                nativeCurrency: {
                  name: 'SepoliaETH',
                  symbol: 'SepoliaETH',
                  decimals: 18,
                },
                blockExplorerUrls: ['https://sepolia.etherscan.io'],
              },
            ],
          })
        } catch (addError) {
          throw new Error('Failed to add Sepolia network to MetaMask')
        }
      } else {
        throw switchError
      }
    }
  },

  switchToLocalhost: async () => {
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0x7a69' }], // Localhost 31337
      })
    } catch (switchError) {
      // This error code indicates that the chain has not been added to MetaMask
      if (switchError.code === 4902) {
        try {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: '0x7a69', // 31337 in hex
                chainName: 'Localhost 8545',
                rpcUrls: ['http://localhost:8545'],
                nativeCurrency: {
                  name: 'ETH',
                  symbol: 'ETH',
                  decimals: 18,
                },
                blockExplorerUrls: [],
              },
            ],
          })
        } catch (addError) {
          throw new Error('Failed to add Localhost network to MetaMask')
        }
      } else {
        throw switchError
      }
    }
  },

  setupEventListeners: () => {
    if (!window.ethereum) return

    // Listen for account changes
    window.ethereum.on('accountsChanged', (accounts) => {
      if (accounts.length === 0) {
        get().disconnectWallet()
      } else {
        get().connectWallet()
      }
    })

    // Listen for chain changes
    window.ethereum.on('chainChanged', (chainId) => {
      set({ chainId: parseInt(chainId, 16) })
    })
  },

}))

export default useWallet

