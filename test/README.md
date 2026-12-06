
## Dependency boundaries

The stream-timeout integration test waits for the first streamed chunk before
advancing the admin fixture's controlled deadline. It verifies terminal timeout
and upstream model abort without requiring both HTTP hops to start within 100 ms.

Tests import only their owner’s implementation and the `@fracto/sdk` npm exports.
Cross-service integration launches isolated owner fixture executables and uses
HTTP contracts; it never imports another service. See the SDK testing README
for fixture authentication, lifecycle and bounded control requests.
