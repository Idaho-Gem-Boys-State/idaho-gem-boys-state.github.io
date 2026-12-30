---
title: "Sponsor Gem Boys State"
eyebrow: "Sponsors & supporters"
intro: "Most delegates attend at no cost to their family. Sponsors help make that possible."
description: "Sponsor a Gem Boys State delegate for $500, or become a program sponsor. Gem Boys State is a 501(c)(3) nonprofit."
cta: false
forms: true
---

{#
  Prices, sponsor levels, "Sold out" switches, the logo deadline, the EIN,
  and the Zeffy address all live in site-details.yaml (sections 5, 14, and 16).
#}

American Legion Gem Boys State Inc is a 501(c)(3) nonprofit organization (EIN: {{ site.sponsors.ein_text }}). Gifts are tax-deductible to the extent allowed by law.

## Sponsor a delegate: {{ site.cost.text }}

If a student's local American Legion Post can't cover his {{ site.cost.text }} fee, your gift pays it. If Posts have covered every student, your gift goes toward other program costs, such as housing and meals. Either way, we match you with a delegate, who will write you a thank-you letter.

Give online below. Zeffy, our free nonprofit giving platform, emails your tax receipt.

{% zeffyEmbed %}

## Program sponsors

Program sponsors help pay for the whole week, from housing and meals to supplies. For {{ site.session.year }}, we're moving to a college campus, and we're working toward college credit for delegates.

Our levels are named for Idaho gems. The star garnet is Idaho's state gem.

{% sponsorLevels %}

**Every sponsor also gets:**

- A handwritten thank-you letter from a delegate
- An invitation to graduation
- Photos of their banner or event for their own marketing, if their level includes one

Each county, city, and event has only one sponsor. We'll share the choices when you get in touch.

Program sponsors can give online with the form above or by check. Donating goods or services instead? See below. Want to talk first? Send a note below to Drew Fenter, Executive Director.

## Donated goods and services

Businesses can give goods or services instead of money. These would help most:

- Bus transportation for delegates
- Printing, banners and shirts
- Program supplies, prizes and trophies
- Food and drinks, arranged with us well in advance because host site rules apply

In-Kind Partners give at least $500 in value. If you donate something already in our budget worth $1,000 or $2,000, you can choose Jasper or Opal benefits instead, if a spot is open. Shirt logos aren't available for donated goods or services.

Please contact us before donating so we can confirm the need and agree on recognition. We'll send a written acknowledgment describing what you gave. For tax purposes, the donor determines its value.

## Become a program sponsor

Tell us a little about your organization and we'll be in touch. There's nothing to upload here.

{% if site.sponsors.logo_deadline_text %}If your level includes your logo, please [email it to us](mailto:{{ site.contact.email }}) by {{ site.sponsors.logo_deadline_text }}.{% endif %}

{% sponsorInquiryForm %}

## Give by check

{% sponsorCheckAddress %}

{% sponsorThanks %}

## Common questions

{% faq "Is my gift tax-deductible?" %}
Yes, to the extent allowed by law. American Legion Gem Boys State Inc is a 501(c)(3) nonprofit (EIN: {{ site.sponsors.ein_text }}), and every gift receives a written receipt. If you donate goods or services, you'll get a written acknowledgment that describes the gift and doesn't state a value.
{% endfaq %}

{% faq "Where is the " ~ site.session.year ~ " session?" %}
At {{ site.venue.name }} in {{ site.venue.city }}. {% if site.session.announced %}It runs {{ site.session.dates_text }}, ending with two days at the Capitol.{% else %}{{ site.session.coming_soon_message }}{% endif %}
{% endfaq %}

{% faq "Do sponsors receive delegates' contact information?" %}
No. Delegates are minors, and we protect their privacy. We recognize sponsors by name and logo, and in person at graduation.
{% endfaq %}
