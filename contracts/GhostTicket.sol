pragma solidity ^08.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract GhostTicket is ZamaEthereumConfig {
    
    struct TicketData {
        string eventName;                    
        euint32 encryptedTicket;        
        uint256 publicTicketId;          
        uint256 publicEventId;          
        string description;            
        address ticketOwner;               
        uint256 purchaseTimestamp;             
        uint32 decryptedTicket; 
        bool isVerified; 
    }
    

    mapping(string => TicketData) public ticketData;
    
    string[] public ticketIds;
    
    event TicketCreated(string indexed ticketId, address indexed owner);
    event TicketVerified(string indexed ticketId, uint32 decryptedTicket);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createTicket(
        string calldata ticketId,
        string calldata eventName,
        externalEuint32 encryptedTicket,
        bytes calldata inputProof,
        uint256 publicTicketId,
        uint256 publicEventId,
        string calldata description
    ) external {
        require(bytes(ticketData[ticketId].eventName).length == 0, "Ticket data already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedTicket, inputProof)), "Invalid encrypted ticket");
        
        ticketData[ticketId] = TicketData({
            eventName: eventName,
            encryptedTicket: FHE.fromExternal(encryptedTicket, inputProof),
            publicTicketId: publicTicketId,
            publicEventId: publicEventId,
            description: description,
            ticketOwner: msg.sender,
            purchaseTimestamp: block.timestamp,
            decryptedTicket: 0,
            isVerified: false
        });
        
        FHE.allowThis(ticketData[ticketId].encryptedTicket);
        
        FHE.makePubliclyDecryptable(ticketData[ticketId].encryptedTicket);
        
        ticketIds.push(ticketId);
        
        emit TicketCreated(ticketId, msg.sender);
    }
    
    function verifyTicket(
        string calldata ticketId, 
        bytes memory abiEncodedClearTicket,
        bytes memory decryptionProof
    ) external {
        require(bytes(ticketData[ticketId].eventName).length > 0, "Ticket data does not exist");
        require(!ticketData[ticketId].isVerified, "Ticket already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(ticketData[ticketId].encryptedTicket);
        
        FHE.checkSignatures(cts, abiEncodedClearTicket, decryptionProof);
        
        uint32 decodedTicket = abi.decode(abiEncodedClearTicket, (uint32));
        
        ticketData[ticketId].decryptedTicket = decodedTicket;
        ticketData[ticketId].isVerified = true;
        
        emit TicketVerified(ticketId, decodedTicket);
    }
    
    function getEncryptedTicket(string calldata ticketId) external view returns (euint32) {
        require(bytes(ticketData[ticketId].eventName).length > 0, "Ticket data does not exist");
        return ticketData[ticketId].encryptedTicket;
    }
    
    function getTicketData(string calldata ticketId) external view returns (
        string memory eventName,
        uint256 publicTicketId,
        uint256 publicEventId,
        string memory description,
        address ticketOwner,
        uint256 purchaseTimestamp,
        bool isVerified,
        uint32 decryptedTicket
    ) {
        require(bytes(ticketData[ticketId].eventName).length > 0, "Ticket data does not exist");
        TicketData storage data = ticketData[ticketId];
        
        return (
            data.eventName,
            data.publicTicketId,
            data.publicEventId,
            data.description,
            data.ticketOwner,
            data.purchaseTimestamp,
            data.isVerified,
            data.decryptedTicket
        );
    }
    
    function getAllTicketIds() external view returns (string[] memory) {
        return ticketIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}