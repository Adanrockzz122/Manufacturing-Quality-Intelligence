# Five-minute demo

Start the product as the [runbook](RUNBOOK.md#run-the-product) describes, well before the demo: the first start takes minutes. The links below open each step directly.

Without a copy of your own, use the [online demo](https://adanrockzz122.github.io/Manufacturing-Quality-Intelligence/): the five steps open there at once, under the same addresses after its own. Of the detours, the virtual factory first takes about half a minute to start.

## Before you begin

Say three things, because the rest depends on them:

- The data is public: SECOM, from a semiconductor line in 2008. It is not aerospace data.
- The signals are anonymous. S060 is a column position, not a sensor anyone can name.
- The project set out to predict failures, and the honest answer was no. The demo shows both sides.

Stay on the path below. The menu holds many more screens, and [If you have longer](#if-you-have-longer) says which are worth a detour.

## 1. What happened, and when? (1 minute)

[Open the overview at period 7](http://localhost:8080/overview?period=7)

- Failures started at 14.8%, fell to 2.0%, and came back to 10.2% for one week. The upright lines show how sure we can be.
- **Dates that stand out** names two dates around which more signals changed together than chance would gather: 13 August and 4 September. Nobody can say from this data why.
- Scroll to **What changed in period 7**. 206 of 590 signals had moved away from everything measured before. Scattered stretches of the same length would give about 17.
- Each tick is a signal. Grey did not shift. Colour and height show how far the others went.
- Point at "For 37 of them": some shifts are changes in how often something was measured.

## 2. Look closer (1 minute)

[Open signal S060](http://localhost:8080/signals?signal=S060)

- Scroll to **Every part over time**. Every dot is a part, and dark diamonds failed. The signal was spread widely while failures were common, then settled. Dashed lines mark the dates on which it changed.
- Over the whole three months, failed parts read higher than passed ones from the same period. The difference is small: an AUC of 0.605.
- Back at the top, switch to **Difference in failed parts**. 14 signals are coloured. Then read the lines below them: such differences, found in earlier parts, were gone in later ones.

## 3. The experiment that failed (1 minute)

[Open the model screen](http://localhost:8080/model)

- In development the model beat chance. On later production its interval includes chance.
- Its scores are not usable as probabilities either: it carried the old failure rate forward while the line moved on.
- Scroll to **Every model on the holdout**. Logistic regression scored higher there. Explain why it was not swapped in: choosing by the final test would make the test meaningless.

## 4. What that means on the floor (1 minute)

[Open the queue with results shown](http://localhost:8080/queue?results=true&inspect=10)

- This is what following the model would look like. Of the 39 parts ranked highest, none failed. Picking at random would find about 2.
- The top part reads "Not scored": it is unlike what the model learned from. The range beside each rank shows how far it moves when the model is fitted again.
- Results are hidden by default, so the ranking can be judged as it would be in use.

## 5. What would it be worth? (1 minute)

[Open the simulator with made-up costs](http://localhost:8080/simulator?parts=1000&rate=6.6&inspect=20&inspection=2&found=10&escaped=110)

- The costs are invented, and the screen says "Simulated". SECOM has none, so the form starts empty.
- With these, inspecting at random saves more than following the model. The useful number is the break-even: what an inspection must achieve before it pays.

## If you have longer

Each takes about a minute. Pick by who is watching.

| Open | Show |
|---|---|
| [Claims](http://localhost:8080/evidence) | Ten claims this project made. Four did not hold, and they stay in the list with the test that decided them |
| [Changes](http://localhost:8080/changes) | The failure rate fell around 21 August, but the date could lie anywhere from 5 to 29 August |
| [Fault lab](http://localhost:8080/lab) (Synthetic) | Plant a change in a signal and see how many parts pass before the monitoring finds it |
| [Virtual factory](http://localhost:8080/factory) (Synthetic) | Break a simulated process, look at its monitoring, then reveal what was really wrong |
| [Ask](http://localhost:8080/ask) | Choose "Why did failures go up?". It answers that the records cannot say, and no language model is involved |

## Questions to expect

| Question | Answer |
|---|---|
| So which signals should we watch? | This data cannot say. The ones that differed early did not keep differing |
| Is the model useless? | Not shown to work. With 24 failures in the final test, nobody could prove it useless either |
| Why not try a better model? | The final test has been used. A new model could not be confirmed on this data |
| Would refitting it regularly have helped? | It was tried on earlier parts. With 22 failures there, no difference could be told |
| Why show a failed result? | Anyone using the scores needs to know it, and hiding it would be worse than the result |
| Would it work on our line? | Nobody can say without your data. The method would carry over, the model would not |
| Can it read our data? | Yes, from a CSV file, for monitoring only. It gives no risk scores there |
| Can others reach it? | The [online demo](HOSTING.md), yes: it runs in each visitor's own browser. A copy run with Docker answers only on its own computer |
