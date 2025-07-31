# Edge Cases - Currently Ambiguous

These cases need clarification on whether they should be valid or invalid.

## 1. Vertical Bar Under Box Corner

Currently flagged as invalid, but might be intentional:

```
┌─────────┐
│  Box A  │
└─────────┘
     │       (Is this valid for showing downward connection?)
     ▼
```

## 2. Arrows Without Boxes

Standalone flow indicators:

```
Start ────▶ Process ────▶ End
  │                         ▲
  └─────────────────────────┘
```

## 3. Mixed Content in Tables

Tables with various content including paths:

```
┌──────────────┬──────────────┬──────────────┐
│ File Path    │ Type         │ Status       │
├──────────────┼──────────────┼──────────────┤
│ /usr/bin     │ Directory    │ OK           │
│ /etc/config  │ File         │ Modified     │
│ C:\Windows   │ Directory    │ N/A          │
└──────────────┴──────────────┴──────────────┘
```

## 4. Annotations and Labels

Mixing box drawing with regular text:

```
┌─────────┐
│  API    │ <- This is the main API endpoint
└────┬────┘
     │ POST /api/v1/data
     ▼
┌─────────┐
│  DB     │ <- PostgreSQL database
└─────────┘
```

## 5. Compact Tree Notation

```
Root
├── Branch 1
│   ├── Leaf 1.1
│   └── Leaf 1.2
└── Branch 2
    └── Leaf 2.1
```

## 6. ASCII Art Labels

```
     ┌─────────┐
     │ Service │
     └────┬────┘
          │
    [ Message Queue ]
          │
          ▼
     ┌─────────┐
     │ Worker  │
     └─────────┘
```

## 7. Multi-line Connections

```
┌─────────┐          ┌─────────┐
│  Box A  │          │  Box B  │
└────┬────┘          └────┬────┘
     │                    │
     │    ┌─────────┐     │
     └───▶│  Box C  │◀────┘
          └─────────┘
```

## 8. Unicode Arrows in Flow

```
┌─────────┐  ⇒  ┌─────────┐  ⇒  ┌─────────┐
│ Step 1  │     │ Step 2  │     │ Step 3  │
└─────────┘     └─────────┘     └─────────┘
```

## 9. Partial Boxes for Continuation

```
┌─────────────┐
│ Long Process│
│ ...         │
│ continuing  │───┐
└─────────────┘   │
                  │
                  ▼
              (next page)
```

## 10. Complex Intersections

```
       ┌─────────┐
       │  Box A  │
       └────┬────┘
            │
    ┌───────┼───────┐
    │       │       │
    ▼       ▼       ▼
┌──────┐ ┌──────┐ ┌──────┐
│Box B │ │Box C │ │Box D │
└──────┘ └──────┘ └──────┘
```