// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "./RoleManager.sol";
import "./AnnouncementLog.sol";

/**
 * @title AcknowledgmentLog
 * @notice Cryptographic proof that a student was informed of an announcement.
 *         When a student signs the acknowledge() transaction, the blockchain
 *         records an immutable, timestamped receipt — permanently solving
 *         the "I didn't know" dispute (Module 2: digital signature = identity proof).
 *
 *         Access control: only STUDENT_ROLE holders whose group matches
 *         the announcement's targetGroup (or targetGroup == "all") may acknowledge.
 */
contract AcknowledgmentLog {
    RoleManager public immutable roleManager;
    AnnouncementLog public immutable announcementLog;

    /// @dev announcementId => student address => acknowledgment timestamp (0 = not acknowledged)
    mapping(uint256 => mapping(address => uint256)) public acknowledgments;

    event Acknowledged(
        uint256 indexed announcementId,
        address indexed student,
        uint256 timestamp
    );

    error NotStudent(address caller);
    error AnnouncementNotFound(uint256 id);
    error GroupMismatch(address student, string studentGroup, string targetGroup);
    error AlreadyAcknowledged(uint256 announcementId, address student);

    modifier onlyStudent() {
        if (!roleManager.isStudent(msg.sender)) {
            revert NotStudent(msg.sender);
        }
        _;
    }

    constructor(address roleManagerAddress, address announcementLogAddress) {
        roleManager = RoleManager(roleManagerAddress);
        announcementLog = AnnouncementLog(announcementLogAddress);
    }

    /**
     * @notice Record that a student has read an announcement.
     *         The signed transaction itself is the non-repudiable proof.
     * @param announcementId  ID of the announcement to acknowledge.
     */
    function acknowledge(uint256 announcementId) external onlyStudent {
        // Validate announcement exists
        if (announcementId == 0 || announcementId > announcementLog.announcementCount()) {
            revert AnnouncementNotFound(announcementId);
        }

        // Prevent duplicate acknowledgments
        if (acknowledgments[announcementId][msg.sender] != 0) {
            revert AlreadyAcknowledged(announcementId, msg.sender);
        }

        // Enforce group membership: student's group must match targetGroup or targetGroup == "all"
        AnnouncementLog.Announcement memory ann = announcementLog.getAnnouncement(announcementId);
        string memory studentGroup = roleManager.getGroup(msg.sender);

        if (
            keccak256(bytes(ann.targetGroup)) != keccak256(bytes("all")) &&
            keccak256(bytes(ann.targetGroup)) != keccak256(bytes(studentGroup))
        ) {
            revert GroupMismatch(msg.sender, studentGroup, ann.targetGroup);
        }

        acknowledgments[announcementId][msg.sender] = block.timestamp;

        emit Acknowledged(announcementId, msg.sender, block.timestamp);
    }

    /**
     * @notice Returns true if a student has acknowledged a given announcement.
     */
    function hasAcknowledged(uint256 announcementId, address student) external view returns (bool) {
        return acknowledgments[announcementId][student] != 0;
    }

    /**
     * @notice Returns the timestamp of a student's acknowledgment (0 if not acknowledged).
     */
    function getAcknowledgmentTimestamp(uint256 announcementId, address student)
        external
        view
        returns (uint256)
    {
        return acknowledgments[announcementId][student];
    }
}
