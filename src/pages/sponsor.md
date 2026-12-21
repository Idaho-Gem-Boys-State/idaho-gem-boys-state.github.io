---
title: "Sponsor Gem Boys State"
eyebrow: "Sponsors & supporters"
intro: "Most delegates attend at no cost to their family. Sponsors help make that possible."
description: "Sponsor a Gem Boys State delegate for $500, or become a program sponsor. Gem Boys State is a 501(c)(3) nonprofit."
cta: false
forms: true
---

{#
  Prices, sponsor levels, "Sold out" switches, the EIN, and the Zeffy
  address all live in site-details.yaml (sections 5, 14, and 16).
#}

American Legion Gem Boys State Inc is a 501(c)(3) nonprofit organization (EIN: {{ site.sponsors.ein_text }}). Gifts are tax-deductible to the extent allowed by law.

## Sponsor a delegate: {{ site.cost.text }}

{{ site.cost.text }} covers one delegate's entire fee. American Legion Posts cover most delegates, so your gift goes to a student whose Post can't, or who has no Post nearby. Tell us who you'd like to help, and we'll match your gift when we can:

{% cards %}
{% card "A specific county", "pin" %}
Support a delegate from the county you call home.
{% endcard %}
{% card "A specific high school", "school" %}
Support a delegate from your alma mater or your kids' school.
{% endcard %}
{% card "Wherever it's needed most", "heart" %}
We'll match your gift with a delegate who needs a sponsor.
{% endcard %}
{% endcards %}

Any delegate gifts we don't need for that go toward the program's other costs, such as housing, meals, and supplies.

Give online below. The form asks who you'd like to help, and Zeffy, our free nonprofit giving platform, emails your tax receipt.

{% zeffyEmbed %}

## Program sponsors

Program sponsors help pay for the whole week, from housing and meals to supplies. For {{ site.session.year }}, we're working toward moving to a college campus, with college credit for delegates. Your gift supports Gem Boys State wherever the session is held.

Our levels are named for Idaho gems. The star garnet is Idaho's state gem.

{% sponsorLevels %}

**Every sponsor also gets** handwritten thank-you cards from delegates, an invitation to graduation, and photos of their banner or event to use in their own marketing. Each county, city, and event has only one sponsor. We'll share the choices when you get in touch.

Program sponsors can give online with the form above or by check. Want to talk first? Send a note below to Drew Fenter, Executive Director.

## Become a program sponsor

Tell us a little about your organization and we'll be in touch. We'll ask for your logo by email later, so there's nothing to upload here.

{% sponsorInquiryForm %}

## Give by check

{% sponsorCheckAddress %}

{% sponsorThanks %}

## Common questions

{% faq "Is my gift tax-deductible?" %}
Yes, to the extent allowed by law. American Legion Gem Boys State Inc is a 501(c)(3) nonprofit (EIN: {{ site.sponsors.ein_text }}), and every gift receives a written receipt.
{% endfaq %}

{% faq "Where is the {{ site.session.year }} session?" %}
In {{ site.venue.city }}, ending with two days at the Idaho State Capitol. We'll confirm the host site and dates as soon as they're final.
{% endfaq %}

{% faq "Do sponsors receive delegates' contact information?" %}
No. Delegates are minors, and we protect their privacy. We recognize sponsors by name and logo, and in person at graduation.
{% endfaq %}
