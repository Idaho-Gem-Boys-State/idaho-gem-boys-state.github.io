---
title: "How to Attend"
eyebrow: "Students, parents & counselors"
intro: "Apply online, get your fee covered, and get confirmed."
description: "Who can attend Gem Boys State, how to apply, what it costs, and what happens after you apply."
# This page is itself the "how to attend" guide, so the usual box at the
# bottom is turned off. It ends with an Apply button instead.
cta: false
---

{% sessionFacts %}

## Who can attend

Gem Boys State is for high school **juniors**, the students who will be seniors next fall. Juniors from **public, private, parochial, and home schools** are all eligible.

Looking for the program for young women? Visit [Idaho Syringa Girls State]({{ site.links.girls_state }}).

## How it works

{% steps %}
1. **Apply online.** Fill out the [application](/apply/). A parent or guardian signs it at the end.
2. **We review your application.** If you're approved, we'll put you in touch with your local American Legion Post.
3. **Get your fee covered.** See [what it costs](#what-it-costs).
4. **Show us your birth certificate.** If you're approved, we'll email you a private link to upload a copy. We check it, then permanently delete it. Please don't email or text it to us.
5. **You're confirmed.** Then [Getting Ready](/getting-ready/) covers what to bring, what to wear, and the bill every delegate writes before arriving.
{% endsteps %}

{% callout "Start early", "garnet" %}
Spots are limited to {{ site.session.capacity }} delegates. Once they fill, a stand-by list is used. {{ site.session.deadline_sentence }} Interviews take time to schedule, so apply early.
{% endcallout %}

## What it costs

The fee is {{ site.cost.text }}. You choose how to cover it when you apply:

{% cards %}
{% card "Through your Post", "heart" %}
**Most students choose this.** Your local American Legion Post interviews you and covers the fee, at no cost to your family. If your Post can't cover it, we'll look for a sponsor, and you won't need an interview.
{% endcard %}
{% card "Through your family", "dollar" %}
Families may choose to pay the fee themselves, so that money can go to another student or toward the cost of running the program. You won't need an interview.
{% endcard %}
{% endcards %}

{% if site.session.fee_due_text %}Either way, the fee is due by **{{ site.session.fee_due_text }}**. {% endif %}{{ site.session.refund_sentence }}

Uniform shirts and three meals a day are provided. Delegates bring money for lunch on the two days at the Idaho State Capitol.

## For parents

{% cards %}
{% card "Who runs the week", "shield" %}
The week is run by volunteers who were delegates in previous years.
{% endcard %}
{% card "Your information", "file" %}
The application asks only what we need, including any health or dietary needs we should plan for. It never asks for insurance, Social Security, or financial information. [How we handle it](/privacy/).
{% endcard %}
{% card "The schedule", "star" %}
The details of the week are kept a surprise on purpose. [Getting Ready](/getting-ready/) covers what to bring, the dress code, and logistics.
{% endcard %}
{% endcards %}

## For school counselors and teachers

You know which juniors are ready for a challenge. Here's how to help one get to Gem Boys State:

- **Share this page.** It's the quickest explanation of how it works.
- **Point them to the [application](/apply/)** and encourage them to apply before the deadline.
- **Print it.** This page prints cleanly as a handout.

## Questions about applying

{% faq "Do I need to contact an American Legion Post first?" %}
No. Apply online, and if you're approved we'll put you in touch. If you already know your Post, you can name it on the application.
{% endfaq %}

{% faq "Do I have to go to a public school?" %}
No. Juniors from public, private, parochial, and home schools are all eligible.
{% endfaq %}

{% faq "What happens if the session is full?" %}
After {{ site.session.capacity }} delegates are confirmed, a stand-by list is used. Email [{{ site.contact.email }}](mailto:{{ site.contact.email }}) to ask about it.
{% endfaq %}

{% faq "Is there a program for young women?" %}
Yes. Visit [Idaho Syringa Girls State]({{ site.links.girls_state }}).
{% endfaq %}

{% faq "When is the session?" %}
{% if site.session.announced %}**{{ site.session.dates_text }}**, at {{ site.venue.name }}.{% else %}{{ site.session.coming_soon_message }}{% endif %}
{% endfaq %}

## Ready?

{% applyButton %}
