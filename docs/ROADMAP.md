# Roadmap

Boardgame Studio is an open core for designing and testing board games on your own computer. A closed platform will add accounts, namespaces and hosted play beside it. [ADR 11](ADR/0011-open-core.md) records that direction, and the [architecture direction](ARCHITECTURE_DIRECTION.md) lists the work and its order.

The work is planned in [GitHub issues](https://github.com/maleksandar/boardgame-studio/milestones). Each milestone has an issue with the `epic` label, and its sub-issues are the work in order.

## Done

- **M0 to M3.4:** the Game SDK, the State Engine, headless play, the testkit, the reference games, the local Studio, plugins, and clients that own the player's experience. [ADR 1](ADR/0001-state-engine-independence.md) to [ADR 10](ADR/0010-no-scene-toolkit.md) record the decisions.

## Next

| Milestone | What it brings                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------- |
| M3.6      | The open core gets clean, versioned seams: one match host core, protocol version 2, the game bundle, and more |
| M3.7      | Public repositories core (with the Studio) and games; core packages on npm and GitHub Packages                |
| M3.8      | Two more games, built in the games repository from the published core                                         |
| M4        | Batches of simulations on the designer's own computer                                                         |
| M5        | The platform alpha: accounts, namespaces, published game bundles and hosted playtests in a sandbox            |
| M5.5      | Subscriptions and managed services                                                                            |
| M6 to M8  | AI: an advisor, a design agent, and experiments that compare designs                                          |

## History

The first [development plan](history/board-game-platform-development-plan.md) and the [SDK review](history/SDK_REVIEW.md) are kept for their reasoning. Where they disagree with the decision records, the records win.
