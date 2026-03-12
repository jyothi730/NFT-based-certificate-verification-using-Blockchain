// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC721/IERC721.sol";

contract CertificateNFT is ERC721, ERC721URIStorage, Ownable {

    uint256 private _tokenIdCounter;

    struct Certificate {
        bytes32 certificateHash;
        string ipfsCID;
        address student;
        address issuer;
        uint256 issueDate;
        bool revoked;
    }

    mapping(uint256 => Certificate) public certificates;
    mapping(address => bool) public authorizedIssuers;

    event IssuerAuthorized(address indexed issuer);
    event IssuerRevoked(address indexed issuer);

    event CertificateIssued(
        uint256 indexed tokenId,
        address indexed student,
        address indexed issuer,
        bytes32 certificateHash,
        string ipfsCID
    );

    event CertificateRevoked(uint256 indexed tokenId);

    modifier onlyAuthorizedIssuer() {
        require(authorizedIssuers[msg.sender], "Not authorized issuer");
        _;
    }

    constructor() ERC721("AcademicCertificate", "ACERT") Ownable(msg.sender) {
        _tokenIdCounter = 1;

        authorizedIssuers[msg.sender] = true;
        emit IssuerAuthorized(msg.sender);
    }

    // -----------------------------
    // Issuer Management
    // -----------------------------

    function authorizeIssuer(address issuer) external onlyOwner {
        authorizedIssuers[issuer] = true;
        emit IssuerAuthorized(issuer);
    }

    function revokeIssuer(address issuer) external onlyOwner {
        authorizedIssuers[issuer] = false;
        emit IssuerRevoked(issuer);
    }

    // -----------------------------
    // Issue Certificate
    // -----------------------------

    function issueCertificate(
        address student,
        bytes32 certificateHash,
        string memory ipfsCID
    ) external onlyAuthorizedIssuer returns (uint256) {

        require(student != address(0), "Invalid student address");
        require(certificateHash != bytes32(0), "Invalid certificate hash");
        require(bytes(ipfsCID).length > 0, "Invalid IPFS CID");

        uint256 tokenId = _tokenIdCounter;
        _tokenIdCounter++;

        _safeMint(student, tokenId);

        string memory metadataURI = string(
            abi.encodePacked("ipfs://", ipfsCID)
        );

        _setTokenURI(tokenId, metadataURI);

        certificates[tokenId] = Certificate({
            certificateHash: certificateHash,
            ipfsCID: ipfsCID,
            student: student,
            issuer: msg.sender,
            issueDate: block.timestamp,
            revoked: false
        });

        emit CertificateIssued(
            tokenId,
            student,
            msg.sender,
            certificateHash,
            ipfsCID
        );

        return tokenId;
    }

    // -----------------------------
    // Revoke Certificate
    // -----------------------------

    function revokeCertificate(uint256 tokenId) external {

        require(_ownerOf(tokenId) != address(0), "Certificate does not exist");

        Certificate storage cert = certificates[tokenId];

        require(cert.issuer == msg.sender, "Only issuer can revoke");
        require(!cert.revoked, "Already revoked");

        cert.revoked = true;

        emit CertificateRevoked(tokenId);
    }

    // -----------------------------
    // Certificate Queries
    // -----------------------------

    function getCertificate(uint256 tokenId)
        public
        view
        returns (
            bytes32 certificateHash,
            string memory ipfsCID,
            address student,
            address issuer,
            uint256 issueDate,
            bool revoked
        )
    {
        require(_ownerOf(tokenId) != address(0), "Certificate does not exist");

        Certificate storage cert = certificates[tokenId];

        return (
            cert.certificateHash,
            cert.ipfsCID,
            cert.student,
            cert.issuer,
            cert.issueDate,
            cert.revoked
        );
    }

    function isValid(uint256 tokenId) public view returns (bool) {

        if (_ownerOf(tokenId) == address(0)) {
            return false;
        }

        return !certificates[tokenId].revoked;
    }

    function getTotalMinted() public view returns (uint256) {
        return _tokenIdCounter - 1;
    }

    // -----------------------------
    // Soulbound NFT (Disable Transfer)
    // -----------------------------

    function _update(address to, uint256 tokenId, address auth)
        internal
        override(ERC721)
        returns (address)
    {
        address from = _ownerOf(tokenId);

        if (from != address(0)) {
            revert("Certificates are non-transferable (Soulbound)");
        }

        return super._update(to, tokenId, auth);
    }

    function approve(address, uint256)
        public
        pure
        override(ERC721, IERC721)
    {
        revert("Certificates are non-transferable (Soulbound)");
    }

    function setApprovalForAll(address, bool)
        public
        pure
        override(ERC721, IERC721)
    {
        revert("Certificates are non-transferable (Soulbound)");
    }

    // -----------------------------
    // Required Overrides
    // -----------------------------

    function tokenURI(uint256 tokenId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (string memory)
    {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}