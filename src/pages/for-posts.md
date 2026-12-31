---
title: "For Legion Posts"
eyebrow: "Post Commanders & Boys State Chairmen"
intro: "How your Post takes part: interview the applicants we refer to you, and cover the fee for delegates from your community."
description: "How American Legion Posts take part in Gem Boys State: referrals, interviews, paying the delegate fee, deadlines, and documents."
cta: false
---

{% sessionFacts "posts" %}

## How it works

{% steps %}
1. **Students apply online.** Share our [Apply page](/apply/) with juniors, families, and school counselors in your area.
2. **We refer approved applicants to you.** Gem Boys State staff review every application and refer approved applicants to their local Post.
3. **Your Post interviews each applicant it's covering.**{% if site.session.interview_text %} Please finish interviews and tell us who you're covering by **{{ site.session.interview_text }}**.{% endif %}
4. {% if site.online.zeffy_live %}**Your Post pays the fee by check or online.** Pay {{ site.cost.text }} per delegate ([see how](#how-to-pay)){% else %}**Your Post pays the fee by check.** Mail a check for {{ site.cost.text }} per delegate (address below){% endif %}{% if site.session.fee_due_text %}, so it reaches us by **{{ site.session.fee_due_text }}**{% endif %}. If your Post can't cover a delegate, let us know as soon as you can, so we can look for a sponsor. That delegate won't need an interview.
5. **The delegate is confirmed.**
{% endsteps %}

Some families choose to pay the fee themselves. Those applicants don't need a Post interview, so we won't refer them to you.

**No paperwork to mail.** Delegates submit their own information to us, so Posts don't need to send application pages or birth certificates.

{% if site.online.zeffy_live %}## How to pay

Your Post can pay online or by check, whichever is easier.

### Pay online

Pay only for students Gem Boys State has approved and your Post has agreed to cover. Choose one ticket per student, and have each student's full name and Applicant ID ready. To pay exactly {{ site.cost.text }} per student, set the optional Zeffy contribution to $0.

{% payFeeButton %}

{% endif %}### Where to mail checks

{% mailingAddress %}

**Make checks payable to:** {{ site.cost.check_payable_to_text }}

## Cost and refunds

- **{{ site.cost.text }} per delegate,** paid by the delegate's Post or family, or by a sponsor if the Post can't cover it.
- **Refunds:** {{ site.session.refund_sentence }}

## Sponsors

Sponsorships are for delegates whose Post can't cover the fee, so we count on Posts first. Businesses, community groups, and individuals can sponsor a delegate or support the program as a whole. Point anyone who wants to help to our [Sponsor page](/sponsor/).

## Spread the word

Help local juniors find out about Gem Boys State. Share our [How to Attend](/how-to-attend/) page with high school counselors, teachers, and families in your area. It explains the program and how to apply, and it prints cleanly as a handout.

## Documents for Posts

{% documentList "posts" %}

## Questions?

Contact us about interviews, payment, or anything else.

{% contactList %}
