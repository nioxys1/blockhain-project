// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "./RoleManager.sol";

/**
 * @title AnnouncementLog
 * @notice Immutable on-chain registry for academic announcements.
 *         Each announcement is stored with its SHA-256 content hash, category,
 *         target group, timestamp, and publisher address — guaranteeing
 *         non-repudiation and tamper-evidence.
 */
contract AnnouncementLog {
    RoleManager public immutable roleManager;

    struct Announcement {
        bytes32 contentHash;   // SHA-256 of the announcement text
        string  category;      // "exam" | "deadline" | "schedule" | "general"
        string  targetGroup;   // "all" | "MF1" | "MF2" | …
        uint256 timestamp;     // block.timestamp at publication
        address publisher;     // professor wallet address
    }

    mapping(uint256 => Announcement) public announcements;
    uint256 public announcementCount;

    event AnnouncementPublished(
        uint256 indexed id,
        bytes32 indexed contentHash,
        string  category,
        string  targetGroup,
        address indexed publisher,
        uint256 timestamp
    );

    error NotProfessor(address caller);
    error AnnouncementNotFound(uint256 id);
    error EmptyHash();
    error EmptyCategory();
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
     * @notice Publish a new announcement on-chain.
     * @param contentHash  SHA-256 hash of the announcement body (computed off-chain).
     * @param category     Category string (exam, deadline, schedule, general).
     * @param targetGroup  Target audience group, or "all".
     * @return id          The sequential ID of the new announcement.
     */
    function publish(
        bytes32 contentHash,
        string calldata category,
        string calldata targetGroup
    ) external onlyProfessor returns (uint256 id) {
        if (contentHash == bytes32(0)) revert EmptyHash();
        if (bytes(category).length == 0) revert EmptyCategory();
        if (bytes(targetGroup).length == 0) revert EmptyTargetGroup();

        id = ++announcementCount;

        announcements[id] = Announcement({
            contentHash: contentHash,
            category: category,
            targetGroup: targetGroup,
            timestamp: block.timestamp,
            publisher: msg.sender
        });

        emit AnnouncementPublished(id, contentHash, category, targetGroup, msg.sender, block.timestamp);
    }

    /**
     * @notice Verify an announcement's integrity.
     * @param id           Announcement ID.
     * @param contentHash  Hash to compare against the on-chain record.
     * @return             True if the hashes match.
     */
    function verify(uint256 id, bytes32 contentHash) external view returns (bool) {
        if (id == 0 || id > announcementCount) revert AnnouncementNotFound(id);
        return announcements[id].contentHash == contentHash;
    }

    /**
     * @notice Retrieve a full announcement struct by ID.
     */
    function getAnnouncement(uint256 id) external view returns (Announcement memory) {
        if (id == 0 || id > announcementCount) revert AnnouncementNotFound(id);
        return announcements[id];
    }
}
