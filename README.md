# Skills

My Claude Code skills, grouped into plugins.

```
/plugin marketplace add RohanSRamnani/skills
/plugin install fun@rohan-skills
```

| Plugin | Skills |
|---|---|
| `fun` | [tv-home](plugins/fun/skills/tv-home/SKILL.md): your own TV home screen and phone remote |
| `adlc` | [planning to merged PR with parallel agents](https://github.com/RohanSRamnani/adlc-plugin) (lives in its own repo) |

## In progress

Skill refining and publishing in progress :)

## tv-home

Swaps your TV's home screen for your own and adds a phone remote with voice, typing and a sketch pad that draws on the TV. Claude first works out what your TV allows (LG, Google TV, Samsung, Fire TV, Roku, or it looks yours up), then builds the most it can. Tell Claude "set up my TV home screen". Fully tested on LG webOS so far.

<p>
  <img src="gallery/tv-home/tv-home.jpg" width="640" alt="The TV home screen: a greeting, the time, a hand-drawn note and a dock of app logos">
  <img src="gallery/tv-home/phone-remote.png" width="200" alt="The phone remote: app strip, keyboard, pencil and mic keys, a touch pad, Back, Home and volume">
</p>
<p>
  <img src="gallery/tv-home/tv-idle.gif" width="640" alt="The idle screen: the time drifts across a warm room, then turns into a ring of standing stones">
</p>

## Layout

```
.claude-plugin/marketplace.json   the list of plugins (add one line per plugin)
plugins/<plugin>/                 one plugin per theme: fun, design, coding...
  .claude-plugin/plugin.json
  skills/<skill>/SKILL.md         one folder per skill, plus whatever it needs
gallery/<skill>/                  pictures for this page; kept out of plugins so installs stay small
```
