# Should Offscript switch to OAGO?

Read the [updated decision brief](next/BRIEF.md) for the latest experiments.

**Keep the current release. Try OAGO privately for group planning first.**

Imagine 200 guests moving through three rounds of conversation. That gives us 600 chances for someone to sit with at least one person who shares an interest. In one test set, the existing release averaged 270 of those chances. OAGO averaged 511. Everyone still met 12 different people. The extra planning took about four milliseconds at the median on the test machine.

That is a reason to test the idea with people. A shared interest can give two guests something to talk about. We still have no evidence that they enjoyed the conversation or wanted to stay in touch.

## What changed

OAGO looks at the options each person has. When one guest has many good choices and another has very few, it can give the second guest priority. It also checks if exchanging partners would help. In 500 small simulated events it reached about 98.6% of the best possible score on average. That percentage measures our own rules for matching. It says nothing about the percentage of guests who would be happy.

Guests can add new interests immediately. Someone who wants to learn audio mixing can also be paired with someone offering to teach it. The system needs help with unfamiliar synonyms. It cannot reliably infer meaning from every phrase.

The biggest concern is who gets left out. In a separate test only 36% of guests without listed interests got a proposed partner. An optional round for people who explicitly welcome an introduction without a shared interest raised this to 91% when everyone accepted. We cannot assume everyone will agree.

## What to try next

Let a host compare two anonymous drafts privately. Keep the existing seating system. OAGO placed people faster in these tests, but slightly fewer sat beside someone with a shared interest. Give guests an easy way to decline. Ask privately if they had a useful conversation and if they felt comfortable. Stop the trial if a restriction fails or someone feels pressured.

All results came from synthetic events. No attendee records were used. No live service changed.
