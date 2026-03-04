// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title CertificateRegistry
 * @dev Baseline (unoptimized) certificate registry used for comparison tests.
 *      Implements the same external interface as the optimized version but
 *      prioritizes readability over gas efficiency.
 */
contract CertificateRegistry {
    struct Certificate {
        string holderName;
        string course;
        uint256 issuedAt;
        uint256 validUntil;
        string ipfsHash;
        address issuer;
        bool revoked;
        string revokeReason;
    }

    struct Batch {
        address issuer;
        uint256 issuedAt;
        bool revoked;
        string revokeReason;
    }

    address public owner;
    mapping(address => bool) public authorizedIssuers;
    mapping(bytes32 => Certificate) private certificates;
    mapping(bytes32 => Batch) private batches;

    event IssuerAuthorized(address indexed issuer);
    event IssuerRevoked(address indexed issuer);
    event CertificateIssued(bytes32 indexed certId, address indexed issuer);
    event CertificateRevoked(bytes32 indexed certId, string reason);
    event BatchIssued(bytes32 indexed merkleRoot, address indexed issuer);
    event BatchRevoked(bytes32 indexed merkleRoot, string reason);

    modifier onlyOwner() {
        require(msg.sender == owner, "Only contract owner");
        _;
    }

    modifier onlyIssuer() {
        require(authorizedIssuers[msg.sender], "Not authorized issuer");
        _;
    }

    constructor() {
        owner = msg.sender;
        authorizedIssuers[msg.sender] = true;
        emit IssuerAuthorized(msg.sender);
    }

    // --- Issuer management ---
    function authorizeIssuer(address issuer) external onlyOwner {
        authorizedIssuers[issuer] = true;
        emit IssuerAuthorized(issuer);
    }

    function revokeIssuer(address issuer) external onlyOwner {
        authorizedIssuers[issuer] = false;
        emit IssuerRevoked(issuer);
    }

    // --- Certificate lifecycle ---
    function issueCertificate(
        string memory holderName,
        string memory course,
        uint256 validUntil,
        string memory ipfsHash
    ) external onlyIssuer returns (bytes32 certId) {
        certId = keccak256(abi.encode(holderName, course, validUntil, ipfsHash, msg.sender));

        Certificate storage existing = certificates[certId];
        require(existing.issuedAt == 0, "Certificate exists");

        certificates[certId] = Certificate({
            holderName: holderName,
            course: course,
            issuedAt: block.timestamp,
            validUntil: validUntil,
            ipfsHash: ipfsHash,
            issuer: msg.sender,
            revoked: false,
            revokeReason: ""
        });

        emit CertificateIssued(certId, msg.sender);
    }

    function revokeCertificate(bytes32 certId, string memory reason) external onlyIssuer {
        Certificate storage cert = certificates[certId];
        require(cert.issuer == msg.sender, "Not certificate issuer");
        require(!cert.revoked, "Certificate already revoked");

        cert.revoked = true;
        cert.revokeReason = reason;

        emit CertificateRevoked(certId, reason);
    }

    function isValid(bytes32 certId) external view returns (bool) {
        Certificate storage cert = certificates[certId];
        if (cert.issuedAt == 0 || cert.revoked) {
            return false;
        }
        if (cert.validUntil != 0 && block.timestamp > cert.validUntil) {
            return false;
        }
        return true;
    }

    function getCertificate(bytes32 certId)
        external
        view
        returns (
            string memory holderName,
            string memory course,
            uint256 issuedAt,
            uint256 validUntil,
            string memory ipfsHash,
            address issuer,
            bool revoked,
            string memory revokeReason
        )
    {
        Certificate storage cert = certificates[certId];
        return (
            cert.holderName,
            cert.course,
            cert.issuedAt,
            cert.validUntil,
            cert.ipfsHash,
            cert.issuer,
            cert.revoked,
            cert.revokeReason
        );
    }

    // --- Batch operations using Merkle roots ---
    function issueBatch(bytes32 merkleRoot) external onlyIssuer {
        Batch storage batch = batches[merkleRoot];
        require(batch.issuedAt == 0, "Batch exists");

        batches[merkleRoot] = Batch({
            issuer: msg.sender,
            issuedAt: block.timestamp,
            revoked: false,
            revokeReason: ""
        });

        emit BatchIssued(merkleRoot, msg.sender);
    }

    function revokeBatch(bytes32 merkleRoot, string memory reason) external onlyIssuer {
        Batch storage batch = batches[merkleRoot];
        require(batch.issuer == msg.sender, "Not batch issuer");
        require(!batch.revoked, "Batch already revoked");

        batch.revoked = true;
        batch.revokeReason = reason;

        emit BatchRevoked(merkleRoot, reason);
    }

    function verifyBatchCertificate(
        bytes32 merkleRoot,
        bytes32 leaf,
        bytes32[] calldata proof
    ) external view returns (bool valid, bool revoked) {
        Batch storage batch = batches[merkleRoot];
        if (batch.issuedAt == 0) {
            return (false, false);
        }

        valid = _verifyMerkleProof(merkleRoot, leaf, proof);
        revoked = batch.revoked;
        return (valid, revoked);
    }

    function getBatch(bytes32 merkleRoot)
        external
        view
        returns (address issuer, uint256 issuedAt, bool revoked, string memory revokeReason)
    {
        Batch storage batch = batches[merkleRoot];
        return (batch.issuer, batch.issuedAt, batch.revoked, batch.revokeReason);
    }

    function _verifyMerkleProof(
        bytes32 root,
        bytes32 leaf,
        bytes32[] calldata proof
    ) internal pure returns (bool) {
        bytes32 computedHash = leaf;
        for (uint256 i = 0; i < proof.length; i++) {
            bytes32 proofElement = proof[i];
            if (computedHash <= proofElement) {
                computedHash = keccak256(abi.encodePacked(computedHash, proofElement));
            } else {
                computedHash = keccak256(abi.encodePacked(proofElement, computedHash));
            }
        }
        return computedHash == root;
    }
}


