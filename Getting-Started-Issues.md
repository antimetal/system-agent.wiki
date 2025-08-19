# Getting Started Guide - Issues Found

## Date: July 31, 2025

### Summary

Testing the Getting Started guide revealed several critical issues that prevent users from successfully deploying the Antimetal System Agent.

## Issues Identified

### 1. Non-existent Helm Repository

**Problem**: The guide instructs users to add a Helm repository that doesn't exist:

```bash
helm repo add antimetal https://charts.antimetal.com
```

**Error**:

```
Error: looks like "https://charts.antimetal.com" is not a valid chart repository or cannot be reached
```

**Reality**: The project uses Kustomize for deployment, not Helm. No Helm charts exist in the repository.

### 2. No Public Container Images

**Problem**: The deployment requires container images that aren't publicly available:

- `antimetal/agent:latest` - Not found on Docker Hub
- `ghcr.io/antimetal/system-agent:latest` - Returns 403 Forbidden (private repository)

**Impact**: Users cannot deploy the agent without building the image from source first.

### 3. Incorrect Deployment Method

**Problem**: The guide shows Helm-based deployment, but the actual project uses:

- Kustomize for manifest generation
- Makefile targets for deployment (`make deploy`)
- Custom configuration in `config/` directory

### 4. Missing Prerequisites

**Problem**: The guide doesn't mention required build tools:

- Go (for building from source)
- Docker/Containerd (for building images)
- Kustomize (for deployment)
- Make (for using Makefile targets)

### 5. No API Key Instructions

**Problem**: The guide references "Antimetal API credentials" but doesn't explain:

- How to obtain API keys
- Where to register/sign up
- If this is a commercial product or open source

## Recommended Fixes

### 1. Update Deployment Instructions

Replace Helm instructions with accurate Kustomize-based deployment:

```bash
# Clone the repository
git clone https://github.com/antimetal/system-agent.git
cd system-agent

# Build the image (if no public image available)
make docker-build

# Deploy to Kubernetes
make deploy IMG=your-registry/antimetal-agent:latest
```

### 2. Provide Public Images

Either:

- Publish official images to a public registry
- Document how to build images from source
- Provide pre-built binaries

### 3. Clarify Product Status

Add a section explaining:

- Whether this is open source or commercial
- How to obtain API credentials
- Contact information for support

### 4. Add Complete Prerequisites

Update prerequisites section to include:

```markdown
## Prerequisites
- Kubernetes cluster (1.19+)
- kubectl configured to access your cluster
- Go 1.21+ (for building from source)
- Docker or Containerd (for building images)
- make and kustomize tools
- Antimetal API credentials (see [Getting Access](#getting-access))
```

### 5. Add Build Instructions

Include a section on building from source:

```markdown
## Building from Source

1. Clone the repository:
   ```bash
   git clone https://github.com/antimetal/system-agent.git
   cd system-agent
   ```

2. Build the binary:

   ```bash
   make build
   ```

3. Build the container image:

   ```bash
   make docker-build IMG=your-registry/system-agent:dev
   ```

4. Push to your registry:

   ```bash
   docker push your-registry/system-agent:dev
   ```

```

### 6. Update Configuration Examples
Show actual configuration based on the project structure:
```yaml
# Example configuration from config/agent/config.yaml
intake:
  endpoint: "intake.antimetal.com:443"
  apiKey: "${ANTIMETAL_API_KEY}"
  batchSize: 100
  batchInterval: "10s"
```

## Testing Environment

- **Platform**: Ubuntu 22.04 (via Lima VM on macOS)
- **Kubernetes**: K3s v1.33.3
- **Tools**: kubectl, Helm v3.18.4
- **Test Date**: July 31, 2025

## Conclusion

The Getting Started guide needs significant updates to match the actual deployment method and requirements. The current instructions would frustrate users as they cannot possibly work without access to private resources or undocumented build steps.
