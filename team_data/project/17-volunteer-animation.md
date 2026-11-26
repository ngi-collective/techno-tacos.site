# Volunteer animation

Request: the people still looked stiff, and the hammering looked comically robotic. Use animations from Quaternius's Universal Animation Library.

What changed:
- The volunteers are now the library's mannequin, tinted with the two shirt colors, because the library's clips only fit its own skeleton.
- Walking, standing, crouching to lift, and kneeling at a stake all come from real animation clips that blend into each other.
- At each stake a volunteer kneels facing it, lifts the mallet slowly, and strikes fast, three times. The stake sinks one step with each hit.

Follow-up: the mannequin looked ugly, so the volunteers now use Quaternius's Universal Base Characters, a man and a woman with faces and hair, on the same skeleton as the animations.
- The free characters come in underwear only, so the code paints a T-shirt and shorts on each: orange shirt and blue shorts, and yellow shirt and dark shorts.
- The hair texture is grey and made to be tinted: dark brown for one, auburn buns for the other.

Follow-up: carrying the box should use a sideways walk (walk_l and walk_rt). Neither free Standard pack has sideways walks, so the adult chose the free carry walk from Universal Animation Library 2 instead (Walk_Carry_Loop). The volunteers now use it while they carry the box.
