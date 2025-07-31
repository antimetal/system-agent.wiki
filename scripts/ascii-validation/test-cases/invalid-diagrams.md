# Invalid ASCII Diagrams Test Cases

These diagrams have genuine alignment or rendering issues that should be caught.

## 1. Misaligned Vertical Bars

```
┌─────────────┐
│   Box A     │
└─────────────┘
  │            (Error: vertical bar not aligned with box)
  ▼
┌─────────────┐
│   Box B     │
└─────────────┘
```

## 2. Broken Box Corners

```
┌──────────────┐
│   Service    │
└──────────────┘
                │  (Error: vertical bar floating in space)
```

## 3. Mixed ASCII and Unicode

```
+-------------+    ┌─────────┐
| ASCII Box   |    │ Unicode │
+-------------+    └─────────┘
```

## 4. Incomplete Box Drawing

```
┌─────────────
│   Broken    │
└─────────────┘
```

## 5. Mismatched Corners

```
┌─────────────┐
│   Box       │
└─────────────┐  (Error: wrong corner character)
```

## 6. Floating Connectors

```
┌─────────┐     ┌─────────┐
│  Box A  │     │  Box B  │
└─────────┘     └─────────┘
         │              (Error: vertical bar not connected)
```

## 7. Broken Horizontal Lines

```
┌────-────────┐  (Error: ASCII dash in Unicode line)
│   Box       │
└─────────────┘
```

## 8. Misaligned Table Borders

```
┌──────┬──────┬──────┐
│ Col1 │ Col2 │ Col3 │
├──────┼──────┼──────┤
│ Data │ Data │ Data  │  (Error: right border misaligned)
└──────┴──────┴──────┘
```

## 9. Orphaned Connectors

```
┌─────────┐
│  Box A  │
└─────────┘
    │
    │
    ▼       (Error: no target for arrow)
```

## 10. Inconsistent Box Widths

```
┌───────────┐
│   Box A   │
└───────────┘
      │
      ▼
┌─────────────────┐  (Error: boxes should align for vertical connection)
│     Box B       │
└─────────────────┘
```

## 11. Wrong Connection Characters

```
┌─────────┐
│  Box A  │
├─────────┘  (Error: wrong character for corner)
```

## 12. Diagonal Lines (Not Supported)

```
┌─────────┐
│  Box A  │
└─────────┘
    \
     \      (Error: diagonal lines not supported in box drawing)
      ▼
┌─────────┐
│  Box B  │
└─────────┘
```