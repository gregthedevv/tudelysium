// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

/// @title The Ughly Duck
/// @notice Fixed-supply ERC-721 collection on Elysium with three mint phases run one at a time:
///         1 Free mint (allowlist), 2 Whitelist (allowlist), 3 Public (anyone).
///         Each phase has its own price, per-wallet cap and phase cap. Metadata starts hidden.
/// @dev Token ids run from 1 to MAX_SUPPLY. The owner can never raise MAX_SUPPLY.
contract UghlyDuck is ERC721, Ownable {
    using Strings for uint256;

    uint8 public constant CLOSED = 0;
    uint8 public constant FREE = 1;
    uint8 public constant WHITELIST = 2;
    uint8 public constant PUBLIC = 3;

    struct PhaseConfig {
        uint256 price;        // wei per token
        uint256 maxPerWallet; // per address, within this phase
        uint256 cap;          // tokens this phase may mint in total; 0 = up to MAX_SUPPLY
        bool allowlistOnly;   // only addresses on this phase's allowlist
    }

    uint256 public immutable MAX_SUPPLY;
    uint256 public totalSupply;
    uint8 public phase; // CLOSED until the owner starts a phase

    mapping(uint8 => PhaseConfig) public phaseConfig;
    mapping(uint8 => uint256) public phaseMinted;
    mapping(uint8 => mapping(address => uint256)) public mintedIn;
    mapping(uint8 => mapping(address => bool)) public allowlist;
    mapping(uint8 => uint256) public allowlistCount;

    bool public metadataLocked;
    string private _baseTokenURI; // revealed: baseURI + id + ".json"
    string private _hiddenURI;    // before reveal: one URI for every token

    event PhaseSet(uint8 phase);
    event PhaseConfigSet(uint8 indexed phase, uint256 price, uint256 maxPerWallet, uint256 cap, bool allowlistOnly);
    event AllowlistSet(uint8 indexed phase, uint256 changed, bool allowed);
    event Revealed(string baseURI);
    event HiddenURISet(string uri);
    event MetadataLocked();
    event Withdrawn(address to, uint256 amount);

    error MintClosed();
    error NotAllowlisted();
    error ZeroQuantity();
    error SoldOut();
    error PhaseSoldOut();
    error WalletLimit();
    error WrongPayment();
    error BadPhase();
    error Locked();
    error NothingToWithdraw();
    error WithdrawFailed();

    /// @param prices        wei per token for [free, whitelist, public]
    /// @param maxPerWallet  per-wallet cap for [free, whitelist, public]
    /// @param caps          phase caps for [free, whitelist, public] (0 = up to MAX_SUPPLY)
    constructor(
        string memory name_,
        string memory symbol_,
        uint256 maxSupply_,
        uint256[3] memory prices,
        uint256[3] memory maxPerWallet,
        uint256[3] memory caps,
        string memory hiddenURI_
    ) ERC721(name_, symbol_) Ownable(msg.sender) {
        require(maxSupply_ > 0, "bad supply");
        MAX_SUPPLY = maxSupply_;
        _hiddenURI = hiddenURI_;
        for (uint8 i = 0; i < 3; ++i) {
            _setPhaseConfig(i + 1, prices[i], maxPerWallet[i], caps[i], i + 1 != PUBLIC);
        }
    }

    /* ---------------- mint ---------------- */

    function mint(uint256 quantity) external payable {
        uint8 p = phase;
        if (p == CLOSED) revert MintClosed();
        PhaseConfig memory c = phaseConfig[p];
        if (c.allowlistOnly && !allowlist[p][msg.sender]) revert NotAllowlisted();
        if (quantity == 0) revert ZeroQuantity();
        if (totalSupply + quantity > MAX_SUPPLY) revert SoldOut();
        if (c.cap != 0 && phaseMinted[p] + quantity > c.cap) revert PhaseSoldOut();
        if (mintedIn[p][msg.sender] + quantity > c.maxPerWallet) revert WalletLimit();
        if (msg.value != c.price * quantity) revert WrongPayment();

        mintedIn[p][msg.sender] += quantity;
        phaseMinted[p] += quantity;
        _mintMany(msg.sender, quantity);
    }

    /* ---------------- owner ---------------- */

    /// @notice Start a phase (1 free, 2 whitelist, 3 public) or close the mint (0).
    function setPhase(uint8 newPhase) external onlyOwner {
        if (newPhase > PUBLIC) revert BadPhase();
        phase = newPhase;
        emit PhaseSet(newPhase);
    }

    function setPhaseConfig(uint8 p, uint256 price, uint256 maxPerWallet, uint256 cap, bool allowlistOnly) external onlyOwner {
        _setPhaseConfig(p, price, maxPerWallet, cap, allowlistOnly);
    }

    /// @notice Add (allowed = true) or remove addresses on a phase's allowlist.
    function setAllowlist(uint8 p, address[] calldata accounts, bool allowed) external onlyOwner {
        if (p == CLOSED || p > PUBLIC) revert BadPhase();
        uint256 changed;
        for (uint256 i = 0; i < accounts.length; ++i) {
            if (allowlist[p][accounts[i]] != allowed) {
                allowlist[p][accounts[i]] = allowed;
                ++changed;
            }
        }
        if (allowed) allowlistCount[p] += changed;
        else allowlistCount[p] -= changed;
        emit AllowlistSet(p, changed, allowed);
    }

    /// @notice Mint to any address for free (team, giveaways). Capped by MAX_SUPPLY only.
    function ownerMint(address to, uint256 quantity) external onlyOwner {
        if (quantity == 0) revert ZeroQuantity();
        if (totalSupply + quantity > MAX_SUPPLY) revert SoldOut();
        _mintMany(to, quantity);
    }

    function setHiddenURI(string calldata uri) external onlyOwner {
        if (metadataLocked) revert Locked();
        _hiddenURI = uri;
        emit HiddenURISet(uri);
    }

    /// @notice Reveal (or move) metadata: tokenURI becomes baseURI + id + ".json". Must end with "/".
    function setBaseURI(string calldata baseURI_) external onlyOwner {
        if (metadataLocked) revert Locked();
        _baseTokenURI = baseURI_;
        emit Revealed(baseURI_);
    }

    /// @notice Freeze metadata forever. Only after reveal.
    function lockMetadata() external onlyOwner {
        require(bytes(_baseTokenURI).length > 0, "reveal first");
        metadataLocked = true;
        emit MetadataLocked();
    }

    function withdraw(address payable to) external onlyOwner {
        uint256 amount = address(this).balance;
        if (amount == 0) revert NothingToWithdraw();
        (bool ok, ) = to.call{value: amount}("");
        if (!ok) revert WithdrawFailed();
        emit Withdrawn(to, amount);
    }

    /* ---------------- views ---------------- */

    /// @notice Everything the mint page needs in one call.
    function mintInfo(address user)
        external
        view
        returns (
            uint8 currentPhase,
            uint256 minted,
            uint256 maxSupply,
            uint256 price,
            uint256 maxPerWallet,
            uint256 cap,
            uint256 mintedThisPhase,
            uint256 userMinted,
            bool userAllowed
        )
    {
        currentPhase = phase;
        minted = totalSupply;
        maxSupply = MAX_SUPPLY;
        if (currentPhase != CLOSED) {
            PhaseConfig memory c = phaseConfig[currentPhase];
            price = c.price;
            maxPerWallet = c.maxPerWallet;
            cap = c.cap;
            mintedThisPhase = phaseMinted[currentPhase];
            userMinted = mintedIn[currentPhase][user];
            userAllowed = !c.allowlistOnly || allowlist[currentPhase][user];
        }
    }

    function revealed() public view returns (bool) {
        return bytes(_baseTokenURI).length > 0;
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        if (!revealed()) return _hiddenURI;
        return string.concat(_baseTokenURI, tokenId.toString(), ".json");
    }

    /* ---------------- internal ---------------- */

    function _setPhaseConfig(uint8 p, uint256 price, uint256 maxPerWallet, uint256 cap, bool allowlistOnly) private {
        if (p == CLOSED || p > PUBLIC) revert BadPhase();
        require(maxPerWallet > 0, "bad max");
        phaseConfig[p] = PhaseConfig(price, maxPerWallet, cap, allowlistOnly);
        emit PhaseConfigSet(p, price, maxPerWallet, cap, allowlistOnly);
    }

    function _mintMany(address to, uint256 quantity) private {
        uint256 next = totalSupply;
        totalSupply = next + quantity;
        for (uint256 i = 1; i <= quantity; ++i) {
            _safeMint(to, next + i);
        }
    }
}
