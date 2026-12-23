---
permalink: /
title: "About Me"
author_profile: true
redirect_from:
  - /about/
  - /about.html
---

I am an undergraduate at the **University of Michigan** and **Shanghai Jiao Tong University**, studying Computer Science and Electronic and Computer Engineering.

<aside class="phd-notice" role="note" aria-label="Fall 2027 PhD opportunities">
  <p><strong>I am seeking PhD opportunities starting in Fall 2027</strong> in <strong>Human–Computer Interaction (HCI), Human–AI Interaction, and Generative UI (GenUI)</strong>. If you are recruiting PhD students or see a potential research fit, I would love to connect—please <a href="mailto:gecm@umich.edu">get in touch</a>.</p>
</aside>

I am a co-first author of **[Haldir](/a11yltlnav/)**, a paper accepted to **CHI 2027**. At the University of Utah, I worked with **Dr. Yue Jiang** and **Dr. Ben Greenman** to develop Haldir, a tool that uses temporal logic to detect navigation barriers for blind and low-vision users. At Purdue University, I worked with **Dr. Jason Wu** on **RELIEF**, using interaction traces and user feedback to improve AI-generated interfaces. At the University of Michigan, I worked with **Prof. Honglak Lee** on helping web agents adapt to changes in websites.

[CV (PDF)](/files/Chenming_Ge_CV.pdf) · [Email](mailto:gecm@umich.edu)

## Research Interests

Human–Computer Interaction (HCI), Generative UI, Computer-use Agents, Human–AI Interaction, and Accessibility.

## Selected Publications

{% assign ordered_publications = site.publications | sort: 'publication_order' %}
{% for post in ordered_publications %}
  {% if post.category == 'conferences' or post.category == 'preprints' %}
    {% include publication-card.html publication=post %}
  {% endif %}
{% endfor %}

## Research Experience

### [Haldir: Auditing Accessible Navigation with Temporal Logic](/portfolio/a11yltlnav/)

**Research Assistant, University of Utah** · May – Sep 2026<br>
Advisors: Dr. Yue Jiang and Dr. Ben Greenman

I developed Haldir, a property-based checker for accessibility navigation failures encountered by blind and low-vision users interacting with generated interfaces.

[Paper (PDF)](/files/Haldir.pdf) · [arXiv](https://arxiv.org/abs/2609.17959) · [Project Page](/a11yltlnav/)

### [RELIEF: Revision-Based Learning from Interactive Experience and Feedback](/portfolio/generative-ui/)

**Research Assistant, Purdue University** · May – Oct 2026<br>
Advisor: Dr. Jason Wu

I investigated how user interaction traces provided implicit feedback for improving the usability of generated interfaces. This work contributed to RELIEF, which used feedback-guided interface revisions to construct supervision for fine-tuning code generation models.

[Paper (PDF)](/files/RELIEF.pdf) · [Publication Details](/publication/relief/)

### [WebCoEvo: Adversarial Co-Evolution for Web Agents](/portfolio/web-agent-benchmark/)

**Research Assistant, University of Michigan** · Mar – Jun 2026<br>
Advisor: Prof. Honglak Lee

I developed WebCoEvo, an adversarial co-evolution framework that helped web agents adapt to changing websites by learning generalizable reflection rules from their failures.

[More Projects →](/portfolio/)

## Contact

You can reach me at [gecm@umich.edu](mailto:gecm@umich.edu). My [CV](/cv/) includes education and additional research details.
