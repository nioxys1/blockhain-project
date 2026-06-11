// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title RoleManager
 * @notice On-chain RBAC for the Decentralised Academic Assistant.
 *         Manages ADMIN, PROFESSOR, and STUDENT roles, plus group membership
 *         (e.g., "MF1", "MF2", "all"). All other contracts reference this one
 *         for permission enforcement.
 */
contract RoleManager is AccessControl {
    bytes32 public constant PROFESSOR_ROLE = keccak256("PROFESSOR_ROLE");
    bytes32 public constant STUDENT_ROLE = keccak256("STUDENT_ROLE");

    /// @dev Maps wallet address → group identifier (e.g. "MF1", "MF2", "all")
    mapping(address => string) private _groups;

    event GroupAssigned(address indexed account, string group);

    /**
     * @param admin The initial admin who receives DEFAULT_ADMIN_ROLE.
     *              This admin can later grant/revoke all roles.
     */
    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    // -------------------------------------------------------------------------
    // Role management (inherited from AccessControl: grantRole / revokeRole)
    // Only DEFAULT_ADMIN_ROLE can call those.
    // -------------------------------------------------------------------------

    /**
     * @notice Assign a group label to an account.
     * @param account  Wallet address to assign.
     * @param group    Group identifier string (e.g. "MF1", "MF2", "all").
     */
    function assignGroup(address account, string calldata group)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        _groups[account] = group;
        emit GroupAssigned(account, group);
    }

    /**
     * @notice Returns the group of a given account.
     */
    function getGroup(address account) external view returns (string memory) {
        return _groups[account];
    }

    /**
     * @notice Convenience check — returns true if account has PROFESSOR_ROLE.
     */
    function isProfessor(address account) external view returns (bool) {
        return hasRole(PROFESSOR_ROLE, account);
    }

    /**
     * @notice Convenience check — returns true if account has STUDENT_ROLE.
     */
    function isStudent(address account) external view returns (bool) {
        return hasRole(STUDENT_ROLE, account);
    }
}
