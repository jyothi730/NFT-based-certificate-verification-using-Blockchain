// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract CertificateNFT is ERC721, ERC721URIStorage, Ownable {

    uint256 private _tokenIdCounter;

    struct Certificate {
        string ipfsHash;
        bool revoked;
        uint256 validFrom;
        uint256 validUntil;
        string holderName;
        string courseName;
        string revokeReason;
    }

    mapping(uint256 => Certificate) private certificates;

    event CertificateMinted(
        uint256 indexed tokenId,
        address indexed student,
        string ipfsHash,
        string holderName,
        string courseName,
        uint256 validFrom,
        uint256 validUntil
    );

    event CertificateRevoked(
        uint256 indexed tokenId,
        string reason
    );

    constructor() ERC721("AcademicCertificate", "ACERT") Ownable(msg.sender) {
        _tokenIdCounter = 1;
    }

    function mintCertificate(
        address student,
        string memory ipfsHash,
        string memory holderName,
        string memory courseName,
        uint256 validUntil
    ) public onlyOwner returns (uint256) {

        require(student != address(0), "Invalid student address");

        uint256 tokenId = _tokenIdCounter;
        _tokenIdCounter++;

        _safeMint(student, tokenId);

        string memory metadataURI = string(
            abi.encodePacked("ipfs://", ipfsHash)
        );

        _setTokenURI(tokenId, metadataURI);

        certificates[tokenId] = Certificate({
            ipfsHash: ipfsHash,
            revoked: false,
            validFrom: block.timestamp,
            validUntil: validUntil,
            holderName: holderName,
            courseName: courseName,
            revokeReason: ""
        });

        emit CertificateMinted(
            tokenId,
            student,
            ipfsHash,
            holderName,
            courseName,
            block.timestamp,
            validUntil
        );

        return tokenId;
    }

    function revokeCertificate(uint256 tokenId, string memory reason) public onlyOwner {

        require(_ownerOf(tokenId) != address(0), "Certificate does not exist");
        require(!certificates[tokenId].revoked, "Already revoked");

        certificates[tokenId].revoked = true;
        certificates[tokenId].revokeReason = reason;

        emit CertificateRevoked(tokenId, reason);
    }

    function getCertificate(uint256 tokenId)
        public
        view
        returns (
            string memory ipfsHash,
            bool revoked,
            uint256 validFrom,
            uint256 validUntil,
            string memory holderName,
            string memory courseName,
            string memory revokeReason,
            address ownerAddress
        )
    {
        require(_ownerOf(tokenId) != address(0), "Certificate does not exist");

        Certificate memory cert = certificates[tokenId];

        return (
            cert.ipfsHash,
            cert.revoked,
            cert.validFrom,
            cert.validUntil,
            cert.holderName,
            cert.courseName,
            cert.revokeReason,
            ownerOf(tokenId)
        );
    }

    function isValid(uint256 tokenId) public view returns (bool) {

        if (_ownerOf(tokenId) == address(0)) {
            return false;
        }

        Certificate memory cert = certificates[tokenId];

        if (cert.revoked) {
            return false;
        }

        if (cert.validUntil != 0 && block.timestamp > cert.validUntil) {
            return false;
        }

        return true;
    }

    function getTotalMinted() public view returns (uint256) {
        return _tokenIdCounter - 1;
    }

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