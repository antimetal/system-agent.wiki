# System Agent Architecture - Mermaid C4 Diagram

This page demonstrates the System Agent architecture using Mermaid C4 notation, providing a modern alternative to ASCII diagrams.

## High-Level System Architecture (C4 Container Diagram)

```mermaid
C4Container
    title Antimetal System Agent - Container Diagram

    Person_Ext(sre, "SRE/DevOps", "Manages and monitors Kubernetes infrastructure")
    
    System_Boundary(platform, "Antimetal Platform") {
        Container(intake, "Intake Service", "gRPC Service", "Receives and processes telemetry data from agents")
    }
    
    System_Boundary(agent, "System Agent") {
        Container(main, "Main Controller", "Go", "Orchestrates all components and manages lifecycle")
        
        Container(k8s_controller, "K8s Controller", "Controller Runtime", "Watches and reconciles Kubernetes resources")
        Container(intake_worker, "Intake Worker", "gRPC Client", "Streams data to Antimetal platform")
        Container(perf_manager, "Performance Manager", "Go", "Collects system and hardware metrics")
        
        ContainerDb(resource_store, "Resource Store", "BadgerDB", "In-memory key-value store for resources and events")
        
        Container_Boundary(providers, "Cloud Provider Abstraction") {
            Component(eks, "EKS Provider", "Go", "AWS EKS integration")
            Component(gke, "GKE Provider", "Go", "Google GKE integration")
            Component(aks, "AKS Provider", "Go", "Azure AKS integration")
            Component(kind, "KIND Provider", "Go", "Local Kubernetes integration")
        }
    }
    
    System_Ext(k8s, "Kubernetes API Server", "Source of cluster resources and state")
    System_Ext(linux, "Linux Kernel", "Provides system metrics via /proc, /sys, eBPF")
    
    Rel(sre, platform, "Views metrics and alerts")
    Rel(intake_worker, intake, "Streams telemetry data", "gRPC/TLS")
    
    Rel(k8s_controller, k8s, "Watches resources", "HTTPS")
    Rel(perf_manager, linux, "Reads metrics", "File System")
    
    Rel(main, k8s_controller, "Manages")
    Rel(main, intake_worker, "Manages")
    Rel(main, perf_manager, "Manages")
    
    Rel(k8s_controller, resource_store, "Stores resources")
    Rel(perf_manager, resource_store, "Stores metrics")
    Rel(intake_worker, resource_store, "Subscribes to events")
    
    Rel(main, providers, "Uses for cloud metadata")
```

## Component Interaction Flow (C4 Component Diagram)

```mermaid
C4Component
    title System Agent Internal Components - Component Diagram

    Container_Boundary(agent, "System Agent") {
        Component(manager, "Controller Manager", "controller-runtime", "Manages K8s watchers and reconcilers")
        Component(reconcilers, "Reconcilers", "Go", "Process K8s resource changes")
        Component(collectors, "Metric Collectors", "Go", "14 different collector types")
        Component(event_router, "Event Router", "Go Channels", "Distributes events to subscribers")
        Component(batch_queue, "Batch Queue", "Go", "Accumulates messages for efficient transmission")
        
        ComponentDb(resources, "Resources", "BadgerDB", "Normalized K8s/cloud objects")
        ComponentDb(relationships, "Relationships", "BadgerDB", "RDF triplets for object relations")
        ComponentDb(metrics, "Metrics Store", "In-memory", "Performance metrics cache")
    }
    
    Rel(manager, reconcilers, "Creates and manages")
    Rel(reconcilers, resources, "Writes normalized data")
    Rel(collectors, metrics, "Stores collected metrics")
    
    Rel(resources, event_router, "Publishes Add/Update/Delete events")
    Rel(metrics, event_router, "Publishes metric events")
    
    Rel(event_router, batch_queue, "Routes filtered events")
    Rel(batch_queue, "Antimetal Platform", "Streams batched data", "gRPC")
```

## Data Flow Sequence (Mermaid Sequence Diagram)

```mermaid
sequenceDiagram
    participant K8s as Kubernetes API
    participant Informer as Informer/Watcher
    participant Controller as Controller
    participant Store as Resource Store
    participant Router as Event Router
    participant Worker as Intake Worker
    participant Platform as Antimetal Platform

    K8s->>Informer: Resource Change Event
    Informer->>Controller: Add/Update/Delete
    Controller->>Controller: Normalize & Enrich
    Controller->>Store: Store Resource
    Store->>Router: Publish Event
    Router->>Worker: Route to Subscriber
    Worker->>Worker: Convert to Protobuf
    Worker->>Worker: Add to Batch Queue
    
    alt Batch Ready (size or time threshold)
        Worker->>Platform: Stream Batch (gRPC)
        Platform-->>Worker: Acknowledge
    else Network Error
        Worker->>Worker: Exponential Backoff
        Worker->>Platform: Retry Stream
    end
```

## Deployment Architecture (C4 Deployment Diagram)

```mermaid
C4Deployment
    title System Agent Deployment - Deployment Diagram

    Deployment_Node(cluster, "Kubernetes Cluster", "EKS/GKE/AKS/KIND") {
        Deployment_Node(namespace, "antimetal-system", "Namespace") {
            Deployment_Node(pod, "system-agent-pod", "Pod") {
                Container(agent_container, "System Agent", "Distroless Container", "Runs as non-root user 65532")
            }
            
            Deployment_Node(volumes, "Volume Mounts") {
                Container(proc_mount, "/host/proc", "hostPath", "Read-only mount of /proc")
                Container(sys_mount, "/host/sys", "hostPath", "Read-only mount of /sys")
            }
            
            Deployment_Node(rbac, "RBAC Resources") {
                Container(service_account, "ServiceAccount", "antimetal-agent")
                Container(cluster_role, "ClusterRole", "Read pods, nodes, services, etc.")
            }
        }
        
        Deployment_Node(api, "Control Plane") {
            Container(api_server, "API Server", "Kubernetes", "Serves resource information")
        }
    }
    
    Deployment_Node(platform_infra, "Antimetal Infrastructure", "AWS") {
        Container(intake_service, "Intake Service", "gRPC", "Receives telemetry streams")
    }
    
    Rel(agent_container, api_server, "Watches resources", "HTTPS")
    Rel(agent_container, proc_mount, "Reads metrics")
    Rel(agent_container, sys_mount, "Reads metrics")
    Rel(agent_container, intake_service, "Streams data", "gRPC/TLS")
```

## Benefits of Mermaid C4 Diagrams

1. **Scalable Visualization**: C4 model provides multiple levels of abstraction (Context, Container, Component, Code)
2. **Interactive**: Many Markdown renderers make Mermaid diagrams interactive with hover and zoom
3. **Version Control Friendly**: Text-based format works well with Git
4. **Standardized Notation**: C4 is a widely recognized architecture documentation standard
5. **Easy to Maintain**: No manual box alignment or arrow drawing required

## Comparison with ASCII Diagrams

### ASCII Diagram (Original)
- ✅ Works in any text editor/viewer
- ✅ No special rendering required
- ❌ Time-consuming to create and modify
- ❌ Difficult to maintain alignment
- ❌ Limited visual capabilities

### Mermaid C4 Diagram
- ✅ Quick to create and modify
- ✅ Automatic layout and alignment
- ✅ Rich visual capabilities
- ✅ Standardized architecture notation
- ❌ Requires Mermaid-capable renderer
- ❌ May not display in basic text editors

## Additional Diagram Types

### State Diagram for Resource Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Discovered: K8s API Event
    Discovered --> Normalized: Controller Processing
    Normalized --> Stored: Save to BadgerDB
    Stored --> EventPublished: Generate Event
    EventPublished --> Transmitted: Intake Worker
    Transmitted --> [*]: Success
    
    Normalized --> Error: Validation Failed
    Stored --> Error: Storage Failed
    Transmitted --> Retrying: Network Error
    Retrying --> Transmitted: Retry Success
    Retrying --> Error: Max Retries
    Error --> [*]
```

### Performance Collection Flow

```mermaid
flowchart LR
    subgraph Linux["Linux Kernel"]
        proc["/proc/*"]
        sys["/sys/*"]
        ebpf["eBPF Programs"]
    end
    
    subgraph Collectors["Metric Collectors"]
        cpu["CPU Collector"]
        mem["Memory Collector"]
        net["Network Collector"]
        disk["Disk Collector"]
        numa["NUMA Collector"]
        more["...14 types total"]
    end
    
    subgraph Manager["Performance Manager"]
        coord["Coordinator"]
        batch["Batcher"]
        transform["Transformer"]
    end
    
    proc --> cpu
    proc --> mem
    sys --> disk
    sys --> numa
    proc --> net
    ebpf --> more
    
    cpu --> coord
    mem --> coord
    net --> coord
    disk --> coord
    numa --> coord
    more --> coord
    
    coord --> batch
    batch --> transform
    transform --> store[("Resource Store")]
```

## Usage Guidelines

1. **When to Use Mermaid C4**:
   - Architecture overview documentation
   - System design proposals
   - Component relationship visualization
   - Deployment topology documentation

2. **When to Keep ASCII**:
   - README files that must work everywhere
   - Terminal-based documentation
   - Low-level code comments
   - Quick inline diagrams

3. **Best Practices**:
   - Use consistent C4 notation across diagrams
   - Keep diagrams focused on one aspect/level
   - Include both visual and textual descriptions
   - Update diagrams when architecture changes

## Next Steps

- [Architecture Overview](Architecture-Overview) - Detailed component descriptions
- [Component Diagram](Component-Diagram) - Original ASCII version
- [Data Flow](Data-Flow) - Detailed data flow documentation

---

*This diagram uses Mermaid C4 notation. For environments without Mermaid support, see the [ASCII version](Component-Diagram).*