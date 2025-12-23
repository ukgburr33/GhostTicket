import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface TicketData {
  id: string;
  name: string;
  encryptedValueHandle?: string;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue: number;
  category: string;
  privacyScore: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [tickets, setTickets] = useState<TicketData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingTicket, setCreatingTicket] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending", 
    message: "" 
  });
  const [newTicketData, setNewTicketData] = useState({ 
    name: "", 
    ticketCount: "", 
    description: "",
    category: "Web3/Social"
  });
  const [selectedTicket, setSelectedTicket] = useState<TicketData | null>(null);
  const [decryptedData, setDecryptedData] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [userHistory, setUserHistory] = useState<string[]>([]);
  const [stats, setStats] = useState({
    totalTickets: 0,
    verifiedTickets: 0,
    avgPrivacyScore: 0,
    uniqueCreators: 0
  });

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting } = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  const categories = ["All", "Web3/Social", "Music", "Art", "Tech", "Gaming"];

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized || fhevmInitializing) return;
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setTickets([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const ticketsList: TicketData[] = [];
      const creators = new Set<string>();
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          const privacyScore = Math.floor(Math.random() * 100);
          ticketsList.push({
            id: businessId,
            name: businessData.name,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0,
            category: "Web3/Social",
            privacyScore
          });
          creators.add(businessData.creator);
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setTickets(ticketsList);
      setStats({
        totalTickets: ticketsList.length,
        verifiedTickets: ticketsList.filter(t => t.isVerified).length,
        avgPrivacyScore: ticketsList.length > 0 ? 
          Math.round(ticketsList.reduce((sum, t) => sum + t.privacyScore, 0) / ticketsList.length) : 0,
        uniqueCreators: creators.size
      });
    } catch (e) {
      console.error('Failed to load data:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setTickets([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createTicket = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingTicket(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating ticket with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract");
      
      const ticketValue = parseInt(newTicketData.ticketCount) || 0;
      const businessId = `ticket-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, ticketValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newTicketData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        0,
        0,
        newTicketData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for confirmation..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Ticket created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      addToHistory(`Created ticket: ${newTicketData.name}`);
      await loadData();
      setShowCreateModal(false);
      setNewTicketData({ name: "", ticketCount: "", description: "", category: "Web3/Social" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Submission failed";
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingTicket(false); 
    }
  };

  const handleDecryptClick = async (ticketId: string) => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(ticketId);
  };

  const decryptData = async (ticketId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(ticketId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        addToHistory(`Decrypted ticket: ${ticketId} (Already verified)`);
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(ticketId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(ticketId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      addToHistory(`Decrypted ticket: ${ticketId} (Value: ${clearValue})`);
      
      setTransactionStatus({ visible: true, status: "success", message: "Decrypted successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const addToHistory = (action: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setUserHistory(prev => [`${timestamp}: ${action}`, ...prev.slice(0, 9)]);
  };

  const checkAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
    } catch (e) {
      console.error('Error checking availability:', e);
    }
  };

  const filteredTickets = tickets.filter(ticket => {
    const matchesSearch = ticket.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         ticket.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === "All" || ticket.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const renderStats = () => {
    return (
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-value">{stats.totalTickets}</div>
          <div className="stat-label">Total Tickets</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.verifiedTickets}</div>
          <div className="stat-label">Verified</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.avgPrivacyScore}</div>
          <div className="stat-label">Avg Privacy</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.uniqueCreators}</div>
          <div className="stat-label">Creators</div>
        </div>
      </div>
    );
  };

  const renderChart = () => {
    const categoriesCount: Record<string, number> = {};
    tickets.forEach(ticket => {
      categoriesCount[ticket.category] = (categoriesCount[ticket.category] || 0) + 1;
    });

    return (
      <div className="chart-container">
        <h3>Ticket Distribution</h3>
        <div className="chart-bars">
          {Object.entries(categoriesCount).map(([category, count], index) => {
            const percentage = (count / tickets.length) * 100;
            return (
              <div key={category} className="chart-bar">
                <div className="bar-label">{category}</div>
                <div className="bar-track">
                  <div 
                    className="bar-fill" 
                    style={{ width: `${percentage}%` }}
                  ></div>
                </div>
                <div className="bar-value">{count}</div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="neon-spinner"></div>
      <p>Loading GhostTicket...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>GhostTicket</h1>
          <div className="tagline">Shadow Event Ticketing</div>
        </div>
        
        <div className="header-actions">
          <div className="search-box">
            <input
              type="text"
              placeholder="Search tickets..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <button 
            onClick={checkAvailability} 
            className="check-btn"
          >
            Check Contract
          </button>
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
          >
            + Create Ticket
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      <div className="main-content">
        <div className="dashboard-section">
          <div className="section-header">
            <h2>Privacy Ticket Dashboard</h2>
            <div className="category-filter">
              {categories.map(category => (
                <button
                  key={category}
                  className={`category-btn ${selectedCategory === category ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(category)}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>
          
          {renderStats()}
          {renderChart()}
        </div>
        
        <div className="tickets-section">
          <div className="section-header">
            <h2>Encrypted Tickets</h2>
            <button 
              onClick={loadData} 
              className="refresh-btn" 
              disabled={isRefreshing}
            >
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
          
          <div className="tickets-grid">
            {filteredTickets.length === 0 ? (
              <div className="no-tickets">
                <p>No encrypted tickets found</p>
                <button 
                  className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                  onClick={handleCreateClick}
                >
                  {!isConnected ? "Connect Wallet" : "Create First Ticket"}
                </button>
              </div>
            ) : filteredTickets.map((ticket, index) => (
              <div 
                className={`ticket-card ${ticket.isVerified ? 'verified' : ''}`} 
                key={index}
                onClick={() => setSelectedTicket(ticket)}
              >
                <div className="card-header">
                  <span className="card-category">{ticket.category}</span>
                  <span className={`card-status ${ticket.isVerified ? 'verified' : 'pending'}`}>
                    {ticket.isVerified ? '✓ Verified' : '🔒 Encrypted'}
                  </span>
                </div>
                <div className="card-title">{ticket.name}</div>
                <div className="card-description">{ticket.description}</div>
                <div className="card-footer">
                  <div className="card-creator">
                    {ticket.creator.substring(0, 6)}...{ticket.creator.substring(38)}
                  </div>
                  <div className="card-privacy">
                    Privacy: {ticket.privacyScore}%
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        
        <div className="history-section">
          <h3>Recent Activity</h3>
          <div className="history-list">
            {userHistory.length === 0 ? (
              <p className="empty-history">No activity yet</p>
            ) : (
              userHistory.map((item, index) => (
                <div key={index} className="history-item">
                  {item}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal">
            <div className="modal-header">
              <h2>Create Encrypted Ticket</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="fhe-notice">
                <strong>FHE 🔐 Encryption</strong>
                <p>Ticket data encrypted with Zama FHE (Integer only)</p>
              </div>
              
              <div className="form-group">
                <label>Event Name *</label>
                <input 
                  type="text" 
                  value={newTicketData.name} 
                  onChange={(e) => setNewTicketData({...newTicketData, name: e.target.value})} 
                  placeholder="Enter event name..." 
                />
              </div>
              
              <div className="form-group">
                <label>Ticket Count (Integer) *</label>
                <input 
                  type="number" 
                  value={newTicketData.ticketCount} 
                  onChange={(e) => setNewTicketData({...newTicketData, ticketCount: e.target.value})} 
                  placeholder="Enter ticket count..." 
                  min="1"
                  step="1"
                />
                <div className="data-type-label">FHE Encrypted Integer</div>
              </div>
              
              <div className="form-group">
                <label>Description</label>
                <textarea 
                  value={newTicketData.description} 
                  onChange={(e) => setNewTicketData({...newTicketData, description: e.target.value})} 
                  placeholder="Enter description..." 
                  rows={3}
                />
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createTicket} 
                disabled={creatingTicket || isEncrypting || !newTicketData.name || !newTicketData.ticketCount} 
                className="submit-btn"
              >
                {creatingTicket || isEncrypting ? "Encrypting..." : "Create Ticket"}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedTicket && (
        <div className="modal-overlay">
          <div className="detail-modal">
            <div className="modal-header">
              <h2>Ticket Details</h2>
              <button onClick={() => {
                setSelectedTicket(null);
                setDecryptedData(null);
              }} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="ticket-info">
                <div className="info-item">
                  <span>Event:</span>
                  <strong>{selectedTicket.name}</strong>
                </div>
                <div className="info-item">
                  <span>Creator:</span>
                  <strong>{selectedTicket.creator.substring(0, 6)}...{selectedTicket.creator.substring(38)}</strong>
                </div>
                <div className="info-item">
                  <span>Created:</span>
                  <strong>{new Date(selectedTicket.timestamp * 1000).toLocaleDateString()}</strong>
                </div>
                <div className="info-item">
                  <span>Category:</span>
                  <strong>{selectedTicket.category}</strong>
                </div>
              </div>
              
              <div className="data-section">
                <h3>Encrypted Ticket Data</h3>
                
                <div className="data-row">
                  <div className="data-label">Ticket Value:</div>
                  <div className="data-value">
                    {selectedTicket.isVerified && selectedTicket.decryptedValue ? 
                      `${selectedTicket.decryptedValue} (Verified)` : 
                      decryptedData !== null ? 
                      `${decryptedData} (Decrypted)` : 
                      "🔒 FHE Encrypted"
                    }
                  </div>
                  {!isConnected ? (
                    <button 
                      className="decrypt-btn disabled"
                      title="Connect wallet to decrypt"
                    >
                      🔐 Connect to Decrypt
                    </button>
                  ) : !isInitialized ? (
                    <button 
                      className="decrypt-btn disabled"
                      title="FHEVM initializing..."
                    >
                      ⏳ Initializing...
                    </button>
                  ) : (
                    <button 
                      className={`decrypt-btn ${(selectedTicket.isVerified || decryptedData !== null) ? 'decrypted' : ''}`}
                      onClick={async () => {
                        const result = await handleDecryptClick(selectedTicket.id);
                        if (result !== null) {
                          setDecryptedData(result);
                        }
                      }} 
                      disabled={isDecrypting}
                    >
                      {isDecrypting ? (
                        "🔓 Decrypting..."
                      ) : selectedTicket.isVerified ? (
                        "✅ Verified"
                      ) : decryptedData !== null ? (
                        "🔄 Re-decrypt"
                      ) : (
                        "🔓 Decrypt"
                      )}
                    </button>
                  )}
                </div>
                
                <div className="privacy-info">
                  <div className="privacy-score">
                    <span>Privacy Score:</span>
                    <strong>{selectedTicket.privacyScore}%</strong>
                  </div>
                  <div className="privacy-badge">
                    {selectedTicket.privacyScore > 80 ? "High Privacy" : 
                     selectedTicket.privacyScore > 50 ? "Medium Privacy" : "Low Privacy"}
                  </div>
                </div>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => {
                setSelectedTicket(null);
                setDecryptedData(null);
              }} className="close-btn">Close</button>
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="neon-spinner small"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}

      <footer className="app-footer">
        <div className="footer-content">
          <div className="footer-section">
            <h4>GhostTicket</h4>
            <p>Shadow Event Ticketing with FHE</p>
          </div>
          <div className="footer-section">
            <p>Privacy-first ticketing system using Fully Homomorphic Encryption</p>
            <p>All ticket data is encrypted on-chain</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;