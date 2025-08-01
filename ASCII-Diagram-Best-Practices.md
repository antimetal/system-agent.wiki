# ASCII Diagram Best Practices for Claude

## Overview

This guide helps Claude create ASCII diagrams that render correctly across different platforms and pass validation checks. Following these practices ensures diagrams are visually correct and maintainable.

## Core Principles

### 1. Use Unicode Box Drawing Characters

Always use Unicode box-drawing characters for diagrams:

```
Good:  ┌─────┐     Bad:  +-----+
       │     │           |     |
       └─────┘           +-----+
```

**Character Reference:**
- Corners: `┌` `┐` `└` `┘`
- Lines: `─` (horizontal) `│` (vertical)
- Connectors: `├` `┤` `┬` `┴` `┼`
- Arrows: `^` `v` `<--` `-->` or `<--` `-->` `^` `v`

### 2. Maintain Proper Alignment

Every character must align properly in a monospace grid:

```
Good:                    Bad:
┌─────────┐             ┌─────────┐
│  Box A  │             │  Box A  │
└────┬────┘             └────┬────┘
     │                        │
┌────┴────┐              ┌────┴────┐
│  Box B  │              │  Box B  │
└─────────┘              └─────────┘
```

### 3. Complete All Structures

Every box must have matching corners and connected lines:

```
Good:                    Bad:
┌─────────┐             ┌─────────
│ Complete│             │ Broken  │
└─────────┘             └─────────┘
```

## Common Patterns

### Basic Box
```
┌─────────────┐
│   Content   │
└─────────────┘
```

### Connected Boxes (Vertical)
```
┌─────────────┐
│    Box A    │
└──────┬──────┘
       │       
       v       
┌──────┴──────┐
│    Box B    │
└─────────────┘
```

### Connected Boxes (Horizontal)
```
┌─────────┐     ┌─────────┐
│  Box A  │────-->│  Box B  │
└─────────┘     └─────────┘
```

### Tree Structure
```
┌─────────────┐
│    Root     │
└──────┬──────┘
       │
       ├─── ┌─────────┐
       │    │ Child 1 │
       │    └─────────┘
       │
       └─── ┌─────────┐
            │ Child 2 │
            └─────────┘
```

### Table Structure
```
┌─────────┬─────────┬─────────┐
│ Header1 │ Header2 │ Header3 │
├─────────┼─────────┼─────────┤
│ Data 1  │ Data 2  │ Data 3  │
├─────────┼─────────┼─────────┤
│ Data 4  │ Data 5  │ Data 6  │
└─────────┴─────────┴─────────┘
```

## Annotations and Labels

### Arrow Annotations
```
┌─────────────┐
│   Server    │
├─────────────┤
│   Client    │
└─────────────┘
```

### Inline Labels
```
┌─────────────┐
│  Component  │
└──────┬──────┘
       │       
       │ HTTP/2
       v       
┌─────────────┐
│   Service   │
└─────────────┘
```

## Common Mistakes to Avoid

### 1. Mixed Character Sets
```
Wrong:                   Right:
+-----+  ┌─────┐        ┌─────┐  ┌─────┐
| Mix |  │ Box │        │ Box │  │ Box │
+-----+  └─────┘        └─────┘  └─────┘
```

### 2. Floating Elements
```
Wrong:                   Right:
┌─────┐                 ┌─────┐
│ Box │                 │ Box │
└─────┘                 └──┬──┘
   │    (floating)         │
   v                       v
```

### 3. Broken Connections
```
Wrong:                   Right:
┌─────┐     ┌─────┐     ┌─────┐─────┌─────┐
│  A  │  │  │  B  │     │  A  │     │  B  │
└─────┘     └─────┘     └─────┘     └─────┘
```

### 4. Misaligned Boxes
```
Wrong:                   Right:
┌───────┐               ┌─────────┐
│   A   │               │    A    │
└───────┘               └────┬────┘
    │                        │
    v                        v
┌───────────┐           ┌────┴────┐
│     B     │           │    B    │
└───────────┘           └─────────┘
```

## Validation Guidelines

### What the Validator Checks

1. **Character Consistency**: No mixing of ASCII (`+`, `-`, `|`) with Unicode
2. **Structural Integrity**: All boxes properly closed with matching corners
3. **Connection Validity**: Vertical bars connect to valid elements
4. **Alignment**: Elements align properly in the monospace grid

### Acceptable Patterns

These patterns are valid and won't trigger warnings:

1. **Annotations with ASCII**:
   ```
   │ Server │ <- Port 8080  (ASCII dash in annotation is OK)
   ```

2. **Tree Branches**:
   ```
   └─── ┌─────┐  (Different boxes on same line is OK)
   ```

3. **Spaced Connections**:
   ```
   │        │  (Vertical bars with spacing for layout)
   ```

## Testing Your Diagrams

Before finalizing a diagram:

1. **Visual Check**: Ensure it looks correct in a monospace font
2. **Validation**: Run `npm run check:ascii` to catch issues
3. **Cross-Platform**: Test rendering on different platforms if possible

## Quick Reference Card

```
Box Parts:          Arrows:           Connectors:
┌─────┐            <--  -->  ^  v        ├  ┤  ┬  ┴
│     │            <--  -->  ^  v        ┼
└─────┘            

Common Structures:
- Box:      ┌───┐
            │   │
            └───┘

- Flow:     A ──--> B ──--> C

- Tree:     Root
            ├── Child1
            └── Child2
```

## Summary

1. **Always use Unicode** box-drawing characters
2. **Maintain alignment** in monospace grid
3. **Complete all structures** (no broken boxes)
4. **Test with validation** tools
5. **Keep it simple** - complex diagrams are harder to maintain

Following these practices ensures your ASCII diagrams will render correctly and pass validation checks.