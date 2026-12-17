# Five-minute demo

Start the product as the [runbook](RUNBOOK.md#run-the-product) describes, well before the demo: the first start takes minutes. The links below open each step directly.

## Before you begin

Say three things, because the rest depends on them:

- The data is public: SECOM, from a semiconductor line in 2008. It is not aerospace data.
- The signals are anonymous. S060 is a column position, not a sensor anyone can name.
- The project set out to predict failures, and the honest answer was no. The demo shows both sides.

## 1. What happened? (1 minute)

[Open the overview at period 7](http://localhost:8080/overview?period=7)

- Failures started at 14.8%, fell to 2.0%, and came back to 10.2% for one week. The lines show how sure we can be.
- In that week, 206 of 590 signals had moved away from everything measured before. Scattered stretches of the same length would give about 17.
- Each tick is a signal. Grey did not shift. Colour and height show how far the others went.
- Point at "For 37 of them": some shifts are changes in how often something was measured.

## 2. Look closer (1 minute)

[Open signal S060](http://localhost:8080/signals?signal=S060)

- Every dot is a part, and dark diamonds failed. The signal was spread widely while failures were common, then settled.
- Over the whole three months, failed parts read higher than passed ones from the same period. The difference is small: an AUC of 0.605.
- Switch to **Difference in failed parts**. 14 signals are coloured. Then read the line below them: such differences, found in earlier parts, were gone in later ones.

## 3. The experiment that failed (1 minute)

[Open the model screen](http://localhost:8080/model)

- In development the model beat chance. On later production its interval includes chance.
- Its scores are not usable as probabilities either: it carried the old failure rate forward while the line moved on.
- Scroll to **Every model on the holdout**. Logistic regression scored higher there. Explain why it was not swapped in: choosing by the final test would make the test meaningless.

## 4. What that means on the floor (1 minute)

[Open the queue with results shown](http://localhost:8080/queue?results=true&inspect=10)

- This is what following the model would look like. Of the 39 highest scores, none failed. Picking at random would find about 2.
- Results are hidden by default, so the ranking can be judged as it would be in use.

## 5. What would it be worth? (1 minute)

[Open the simulator with made-up costs](http://localhost:8080/simulator?parts=1000&rate=6.6&inspect=20&inspection=2&found=10&escaped=110)

- The costs are invented, and the screen says "Simulated". SECOM has none, so the form starts empty.
- With these, inspecting at random saves more than following the model. The useful number is the break-even: what an inspection must achieve before it pays.

## Questions to expect

| Question | Answer |
|---|---|
| So which signals should we watch? | This data cannot say. The ones that differed early did not keep differing |
| Is the model useless? | Not shown to work. With 24 failures in the final test, nobody could prove it useless either |
| Why not try a better model? | The final test has been used. A new model could not be confirmed on this data |
| Why show a failed result? | Anyone using the scores needs to know it, and hiding it would be worse than the result |
| Would it work on our line? | Nobody can say without your data. The method would carry over, the model would not |
| Can others reach it? | No. It has no login, and answers only on this computer |
