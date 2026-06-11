// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "./RoleManager.sol";

/**
 * @title DocumentRegistry
 * @notice On-chain document hash registry (hash-pointer pattern from Module 2).
 *         When a professor uploads a file, the backend computes its SHA-256 hash
 *         and registers it here. Anyone can later verify a document hasn't been
 *         modified by recomputing the hash and calling verifyDocument().
 */
contract DocumentRegistry {
    RoleManager public immutable roleManager;

    struct Document {
        bytes32 fileHash;      // SHA-256 of the file content
        string  fileName;      // Original file name (for display)
        string  targetGroup;   // "all" | "MF1" | "MF2" | …
        uint256 timestamp;     // block.timestamp at registration
        address publisher;     // professor wallet address
    }

    mapping(uint256 => Document) public documents;
    uint256 public documentCount;

    event DocumentRegistered(
        uint256 indexed id,
        bytes32 indexed fileHash,
        string  fileName,
        string  targetGroup,
        address indexed publisher,
        uint256 timestamp
    );

    error NotProfessor(address caller);
    error DocumentNotFound(uint256 id);
    error EmptyHash();
    error EmptyFileName();
    error EmptyTargetGroup();

    modifier onlyProfessor() {
        if (!roleManager.isProfessor(msg.sender)) {
            revert NotProfessor(msg.sender);
        }
        _;
    }

    constructor(address roleManagerAddress) {
        roleManager = RoleManager(roleManagerAddress);
    }

    /**
     * @notice Register a document's hash on-chain.
     * @param fileHash     SHA-256 of the file bytes (computed off-chain).
     * @param fileName     Human-readable file name.
     * @param targetGroup  Target audience group, or "all".
     * @return id          Sequential document ID.
     */
    function register(
        bytes32 fileHash,
        string calldata fileName,
        string calldata targetGroup
    ) external onlyProfessor returns (uint256 id) {
        if (fileHash == bytes32(0)) revert EmptyHash();
        if (bytes(fileName).length == 0) revert EmptyFileName();
        if (bytes(targetGroup).length == 0) revert EmptyTargetGroup();

        id = ++documentCount;

        documents[id] = Document({
            fileHash: fileHash,
            fileName: fileName,
            targetGroup: targetGroup,
            timestamp: block.timestamp,
            publisher: msg.sender
        });

        emit DocumentRegistered(id, fileHash, fileName, targetGroup, msg.sender, block.timestamp);
    }

    /**
     * @notice Verify a document's integrity.
     * @param id       Document ID.
     * @param fileHash Hash to compare against the on-chain record.
     * @return         True if hashes match.
     */
    function verifyDocument(uint256 id, bytes32 fileHash) external view returns (bool) {
        if (id == 0 || id > documentCount) revert DocumentNotFound(id);
        return documents[id].fileHash == fileHash;
    }

    /**
     * @notice Retrieve a full document struct by ID.
     */
    function getDocument(uint256 id) external view returns (Document memory) {
        if (id == 0 || id > documentCount) revert DocumentNotFound(id);
        return documents[id];
    }
}
