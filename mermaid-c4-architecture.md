# System Agent Architecture - Mermaid Diagrams

This page demonstrates the System Agent architecture using Mermaid diagrams, providing a modern alternative to ASCII diagrams.

## High-Level System Architecture

```mermaid
graph TB
    subgraph Platform[Antimetal Platform]
        IntakeService[Intake Service<br/>gRPC Service]
    end
    
    subgraph Agent[System Agent]
        MainController[Main Controller<br/>Go]
        K8sController[K8s Controller<br/>Controller Runtime]
        IntakeWorker[Intake Worker<br/>gRPC Client]
        PerfManager[Performance Manager<br/>Go]
        ResourceStore[(Resource Store<br/>BadgerDB)]
        
        subgraph Providers[Cloud Providers]
            EKS[EKS Provider]
            GKE[GKE Provider]
            AKS[AKS Provider]
            KIND[KIND Provider]
        end
        
        MainController --> K8sController
        MainController --> IntakeWorker
        MainController --> PerfManager
        MainController --> EKS
        MainController --> GKE
        MainController --> AKS
        MainController --> KIND
        
        K8sController --> ResourceStore
        PerfManager --> ResourceStore
        IntakeWorker --> ResourceStore
    end
    
    K8sAPI[Kubernetes API Server]
    Linux[Linux Kernel<br/>/proc, /sys, eBPF]
    
    K8sController --> K8sAPI
    PerfManager --> Linux
    IntakeWorker --> IntakeService
    
    style IntakeService fill:#e1f5fe
    style ResourceStore fill:#fff3e0
    style K8sAPI fill:#f3e5f5
    style Linux fill:#f3e5f5
```

## Component Interaction Flow

```mermaid
graph LR
    subgraph Components[System Agent Components]
        Manager[Controller Manager<br/>controller-runtime]
        Reconcilers[Reconcilers<br/>Go]
        Collectors[Metric Collectors<br/>14 types]
        EventRouter[Event Router<br/>Go Channels]
        BatchQueue[Batch Queue<br/>Go]
        
        subgraph Storage
            Resources[(Resources<br/>BadgerDB)]
            Relationships[(Relationships<br/>BadgerDB)]
            Metrics[(Metrics Store<br/>In-memory)]
        end
    end
    
    Platform[Antimetal Platform]
    
    Manager --> Reconcilers
    Reconcilers --> Resources
    Collectors --> Metrics
    
    Resources --> EventRouter
    Metrics --> EventRouter
    
    EventRouter --> BatchQueue
    BatchQueue --> Platform
    
    style Resources fill:#fff3e0
    style Relationships fill:#fff3e0
    style Metrics fill:#fff3e0
    style Platform fill:#e1f5fe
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

## Deployment Architecture

```mermaid
graph TB
    subgraph K8sCluster[Kubernetes Cluster]
        subgraph Namespace[antimetal-system namespace]
            subgraph Pod[system-agent-pod]
                AgentContainer[System Agent<br/>Distroless Container<br/>User: 65532]
            end
            
            subgraph Volumes[Volume Mounts]
                ProcMount[/host/proc<br/>hostPath]
                SysMount[/host/sys<br/>hostPath]
            end
            
            subgraph RBAC[RBAC]
                ServiceAccount[ServiceAccount<br/>antimetal-agent]
                ClusterRole[ClusterRole<br/>Read permissions]
            end
        end
        
        subgraph ControlPlane[Control Plane]
            APIServer[API Server<br/>Kubernetes]
        end
    end
    
    subgraph AntimetalInfra[Antimetal Infrastructure]
        IntakeServiceDeploy[Intake Service<br/>gRPC]
    end
    
    AgentContainer --> APIServer
    AgentContainer --> ProcMount
    AgentContainer --> SysMount
    AgentContainer --> IntakeServiceDeploy
    ServiceAccount --> AgentContainer
    ClusterRole --> ServiceAccount
    
    style AgentContainer fill:#e8f5e9
    style IntakeServiceDeploy fill:#e1f5fe
    style APIServer fill:#f3e5f5
```

## Benefits of Mermaid Diagrams

1. **Interactive Visualization**: GitHub and other platforms render Mermaid diagrams with interactive features
2. **Easy Maintenance**: No manual box alignment or arrow drawing required
3. **Version Control Friendly**: Text-based format works well with Git
4. **Multiple Diagram Types**: Support for flowcharts, sequence diagrams, state diagrams, and more
5. **Automatic Layout**: Mermaid handles positioning and spacing automatically

## Comparison with ASCII Diagrams

### ASCII Diagram (Original)

- ✅ Works in any text editor/viewer
- ✅ No special rendering required
- ❌ Time-consuming to create and modify
- ❌ Difficult to maintain alignment
- ❌ Limited visual capabilities

### Mermaid Diagram

- ✅ Quick to create and modify
- ✅ Automatic layout and alignment
- ✅ Rich visual capabilities
- ✅ Native GitHub support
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
    subgraph Linux[Linux Kernel]
        proc[/proc/*]
        sys[/sys/*]
        ebpf[eBPF Programs]
    end
    
    subgraph Collectors[Metric Collectors]
        cpu[CPU Collector]
        mem[Memory Collector]
        net[Network Collector]
        disk[Disk Collector]
        numa[NUMA Collector]
        more[...14 types total]
    end
    
    subgraph Manager[Performance Manager]
        coord[Coordinator]
        batch[Batcher]
        transform[Transformer]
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
    transform --> store[(Resource Store)]
```

## Usage Guidelines

1. **When to Use Mermaid**:
   - Architecture overview documentation
   - System design proposals
   - Component relationship visualization
   - Deployment topology documentation
   - GitHub wiki pages

2. **When to Keep ASCII**:
   - README files that must work everywhere
   - Terminal-based documentation
   - Low-level code comments
   - Quick inline diagrams

3. **Best Practices**:
   - Use consistent diagram styles
   - Keep diagrams focused on one aspect
   - Include both visual and textual descriptions
   - Update diagrams when architecture changes

## Next Steps

- [Architecture Overview](Architecture-Overview) - Detailed component descriptions
- [Component Diagram](Component-Diagram) - Original ASCII version
- [Data Flow](Data-Flow) - Detailed data flow documentation

---

*These diagrams use standard Mermaid notation supported by GitHub. For environments without Mermaid support, see the [ASCII version](Component-Diagram).*
