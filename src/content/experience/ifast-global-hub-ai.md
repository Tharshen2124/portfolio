---
title: ITP Full Stack Engineer Intern at iFAST Global Hub AI
role: ITP Full Stack Engineer Intern
organization: iFAST Global Hub AI
category: work
startDate: 2025-07-21
endDate: 2025-10-31
location: Greater Kuala Lumpur · On-site
summary: Built the iFAST Global Bank (IGB) Automation Testing System, with 150+ Playwright test cases and daily CI runs that alert engineers on Slack.
highlights:
  - Built the iFAST Global Bank (IGB) Automation Testing System, with 150+ Playwright test cases, including 45 debit card scenarios across 3 bank platforms.
  - Set up a scheduled GitLab CI pipeline that runs the suite daily and alerts engineers on Slack when a test fails.
  - Modified Spring Boot endpoints to pull test data, with Spring profiles limiting that access to UAT and staging.
skills: [Playwright, Spring Boot, GitLab CI, FinTech, Confluence]
links:
  - label: LinkedIn post
    url: https://www.linkedin.com/feed/update/urn:li:activity:7402362078940041216/
photos:
  - src: ../../assets/photos/ifast-team.jpg
    alt: "Tharshen with colleagues and interns around the reception desk at iFAST Global Hub AI"
    caption: "With the team at iFAST Global Hub AI"
---

From July to October 2025 I interned as a Full Stack Engineer at iFAST Global Hub AI. Unlike my first internship, I was given my own project: the **iFAST Global Bank (IGB) Automation Testing System**. It was my first close look at how fintech systems work behind the scenes.

## What I built

The system automatically runs through banking scenarios so engineers don't have to test them by hand.

- **150+ Playwright test cases**, including **45 debit card scenarios** across 3 bank platforms
- Test scenarios for **Notice** and **Fixed-Term Deposit** products
- **Spring Boot endpoints** modified to pull test data, with Spring profiles keeping that access to UAT and staging only
- A **scheduled GitLab CI pipeline** that runs the suite daily and alerts engineers on **Slack** through a webhook when a test fails

A test suite is only useful if people can find and fix a failure quickly. The Slack alerts made sure a broken scenario reached the right people without anyone having to go looking for it.

## Structure and documentation

I also wanted whoever inherits the project to be able to work on it easily.

- I standardised the folder and code structure so each project's tests **run in isolation**.
- I wrote the full documentation for the system on **Confluence**, following Confluence best practices.

## What I took away

I used a lot of what I'd learned at MoneyLion here, but I also had to learn new methods, practices and technologies to make it work. Owning a project from start to finish taught me more than any single ticket could. I'm grateful to my colleagues, my supervisor and the other interns for the guidance and good company along the way.
