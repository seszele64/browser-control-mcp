# Browser Control MCP

This is a Firefox browser control MCP server that enables Claude to control a Firefox browser through a WebSocket connection.

## OpenSpec Integration
This project uses OpenSpec for spec-driven development.

### Workflow Commands
- `/opsx-new <change-name>` - Start new change
- `/opsx-continue` - Create next artifact
- `/opsx-ff <change-name>` - Fast-forward all artifacts
- `/opsx-apply` - Implement tasks
- `/opsx-verify` - Validate implementation
- `/opsx-archive` - Complete and sync specs

### Quick Start
1. Run `/opsx-ff <change-name>` to create all planning artifacts
2. Review proposal.md, specs/, design.md, and tasks.md
3. Run `/opsx-apply <change-name>` to implement
4. Run `openspec validate <change-name>` to verify
5. Run `/opsx-archive` when complete
