# Contributing to the Falcon SGNL API Collection

Thank you for your interest in improving the Falcon SGNL API Collection. This repository is a [Bruno](https://www.usebruno.com/) collection for the Falcon SGNL Access, Authentication, and Configuration APIs. Contributions that make the collection more accurate, complete, or easier to use are welcome.

## Ways to contribute

- **Report a problem.** Open a GitHub issue if a request fails, an endpoint or payload is out of date, or the README is unclear.
- **Suggest an improvement.** Open an issue describing the request, folder, or documentation you would like to see added or changed.
- **Submit a pull request.** Fix a request, add a missing endpoint, or improve the documentation.

For questions about the Falcon SGNL platform itself, see the public documentation at [help.sgnl.ai](https://help.sgnl.ai) and [developer.sgnl.ai](https://developer.sgnl.ai). This repository is not a support channel for product issues.

## Reporting issues

Please include:

- The collection folder and request name (for example, `Configuration APIs/Datasources/Create Datasource`)
- What you expected to happen and what happened instead
- The HTTP status code and error message, if any
- Your Bruno version and operating system

Remove tokens, tenant names, and any customer or personal data from anything you paste into an issue.

## Never commit secrets or tenant data

This is the most important rule for this repository. Before you commit, confirm that your changes do not include:

- Bearer tokens, API keys, client secrets, passwords, or personal access tokens
- Real client names or tenant, datasource, or entity IDs from your environment
- Real email addresses, names, or other personal data
- Internal hostnames or URLs

Use placeholders instead:

- Use `{{clientName}}` and the other variables defined in `environments/SGNL Environment Variables.bru`, and leave their values empty.
- Use `user@example.com` and similar clearly fictional values in sample payloads.

Do not commit `.env` files. They are already listed in `.gitignore`.

## Submitting a pull request

1. Fork the repository and create a branch from `main`.
2. Open the collection in Bruno (**Open Collection**, then select the repository folder) and make your changes there. Bruno writes each request to a `.bru` file, so use the app to avoid formatting errors.
3. Run the requests you changed against a non-production tenant and confirm they work.
4. Follow the conventions already in the collection:
   - Name requests by action and resource (for example, `Get Datasource by Id`).
   - Keep each request in the folder for its API area.
   - Use environment variables for URLs and IDs rather than hardcoded values.
   - Add a short description in the request's docs tab when behavior is not obvious.
5. If you add or rename folders, update the **Collection Structure** section of `README.md`.
6. Open a pull request that describes what changed and why, and link any related issue.

A maintainer will review your pull request. We may ask for changes, and we may close pull requests that go unanswered for an extended period.

## Scripts

The `scripts/` folder contains the SSO helper scripts. If you change one, test it on your own machine and describe how you tested it in your pull request. Do not add compiled binaries or archives to the repository.

## Licensing

This project is released under the [MIT License](LICENSE). By submitting a contribution, you agree that it will be licensed under the same terms, and that you have the right to submit it. Do not include content owned by others, such as copyrighted text, trademarks, or logos, unless you have permission to do so.

## Code of Conduct

All participants are expected to follow our [Code of Conduct](CODE_OF_CONDUCT.md). Please be respectful and constructive in all issues, pull requests, and discussions.
