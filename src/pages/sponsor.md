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

Gem Boys State is a 501(c)(3) nonprofit organization (EIN: {{ site.sponsors.ein_text }}). Gifts are tax-deductible to the extent allowed by law.

## Sponsor a delegate: {{ site.cost.text }}

{{ site.cost.text }} covers one delegate's entire fee. American Legion Posts cover most delegates, so your gift goes to a student whose Post can't. Tell us who you'd like to help, and we'll match your gift when we can:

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

Give online below. The form asks who you'd like to help, and Zeffy, our free nonprofit giving platform, emails your tax receipt.

{% zeffyEmbed %}

## Program sponsors

Program sponsors help pay for the whole week, including the cost of hosting the session. Some levels have a limited number of spots.

{% sponsorLevels %}

Program sponsors can give online with the form above or by check. Want to talk first? Send us a note below.

## Become a program sponsor

Tell us a little about your organization and we'll be in touch. We'll ask for your logo by email later, so there's nothing to upload here.

{% sponsorInquiryForm %}

## Give by check

{% sponsorCheckAddress %}

{% sponsorThanks %}

## Hosting Gem Boys State

Gem Boys State {{ site.session.year }} will be held at {{ site.venue.name }}. We welcome conversations with Idaho colleges, universities, and organizations interested in hosting or supporting the program. Email [{{ site.contact.email }}](mailto:{{ site.contact.email }}).
