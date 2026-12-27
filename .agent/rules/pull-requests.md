# Repository agent instructions

- Make changes on a feature branch and open pull requests targeting `dev`.
- Never push directly to `dev` or `master`. Do not target `master` with agent-created pull requests; promotion from `dev` to `master` is a maintainer release step.
- Never commit, print, or include Cloudflare credentials or other secrets in code, logs, or pull requests. Use Cloudflare Pages Git integration for deployments; do not put Cloudflare API tokens in GitHub.
