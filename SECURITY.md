# Security

**Please do not report a security problem in a public issue.** Open the page **Security** of this repository on GitHub and choose **Report a vulnerability**. Only the people who work on the project can read it.

Say what somebody could do with the problem, how you found it, and which version you used. We answer there, and say when it is repaired.

Only the newest version gets repairs, because everything is still a prerelease.

A game and its plugins run with your permissions when you start them with `bgs`, like every package from npm. That is known, and [the decision](docs/decisions/projects.md#the-studio) explains it. A way out of the [sandbox](docs/decisions/bundles.md#the-sandbox), or from the page of a game to the Studio, is a security problem.
