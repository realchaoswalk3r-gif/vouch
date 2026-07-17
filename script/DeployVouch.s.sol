// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {Vouch} from "../src/Vouch.sol";

contract DeployVouch is Script {
    function run() external returns (Vouch vouch) {
        vm.startBroadcast();
        vouch = new Vouch();
        vm.stopBroadcast();
    }
}

