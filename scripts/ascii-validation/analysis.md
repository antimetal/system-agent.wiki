# ASCII Diagram Checker Analysis

## Current Limitations and False Positives

### 1. Arrow Connectors Not Recognized
The script doesn't recognize arrow characters (▲, ▼, ◄, ►) as valid connection points for vertical bars. This causes false positives when diagrams use arrows to show data flow.

**Example:**
```
└────▲────┘
     │ Data Flow
```
Current: Flags as error
Expected: Should be valid

### 2. Tree Structure Connections
The script doesn't recognize └ and ┴ as valid characters above vertical bars, breaking tree-style diagrams.

**Example:**
```
└─────────┘
     │
     ├── Branch 1
     └── Branch 2
```
Current: Flags vertical bar under └ as error
Expected: Should be valid for tree structures

### 3. Content vs Structural Pipes
The script can't distinguish between pipes that are part of table content vs structural box drawing.

**Example:**
```
│ /proc/meminfo│    │ Network     │
```
Current: May flag content pipes incorrectly
Expected: Should only check structural elements

### 4. Spacing Between Boxes
The script is too strict about vertical bars in spacing between boxes, not recognizing valid connection patterns.

**Example:**
```
┌─────┐    ┌─────┐
│ Box │    │ Box │
└─────┘    └─────┘
   │          │
   ▼          ▼
```
Current: Flags vertical bars not directly under box corners
Expected: Should allow connection lines in spacing

### 5. Mixed Character Sets in Valid Contexts
Some diagrams legitimately mix Unicode box drawing with other characters for labels or annotations.

**Example:**
```
┌─────────┐
│ Server  │ <--- Port 8080
└─────────┘
```
Current: May flag ASCII dash in arrow
Expected: Should allow in annotations

## Patterns That Need Support

1. **Arrow Connectors**: ▲, ▼, ◄, ► should be valid connection points
2. **Tree Structures**: └, ├, ─ combinations for hierarchical displays
3. **Flow Indicators**: Allow arrows and labels outside box structures
4. **Table Content**: Distinguish table cells from structural elements
5. **Annotations**: Allow mixed characters in labels and descriptions