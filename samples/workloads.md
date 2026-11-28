# Sample Workloads

Page-reference sequences you can paste into the **Custom sequence** box on the
Adaptive Memory Management page (comma or space separated). Page numbers are
global page ids; with a fresh configuration, create a process first so these
ids exist, or use any non-negative ids — the Module 3 simulator accepts any
page id in a custom sequence.

## 1. Classic textbook string (Silberschatz)

```
7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1
```

With 3 frames the exact expected results are: **FIFO = 15 faults, LRU = 12
faults**. Use the Performance Comparison page to verify.

## 2. High locality (favours LRU under the adaptive controller)

```
1, 2, 3, 1, 2, 3, 1, 2, 1, 3, 2, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 1, 3
```

## 3. Sequential scan (favours FIFO under the adaptive controller)

```
0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19
```

## 4. Mixed phases

```
0, 1, 2, 3, 4, 5, 9, 2, 14, 7, 3, 3, 5, 3, 5, 3, 5, 3, 2, 2, 4, 2, 4, 6, 4, 6
```

## 5. Belady's anomaly demo (FIFO)

```
1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5
```

Run it with 3 frames, then with 4 frames: FIFO faults go **up** from 9 to 10,
while LRU improves. A good viva talking point.
