+++
title = "봉봉봉 상점 자료"
# 상점(static/shop/)이 읽는 목록: 블로그 게임 목록(data/games.yaml)과 화풍(배포 때 hwapongstuy에서 만든 data/gallery.json).
# 게임·화풍이 늘면 손대지 않아도 상점에 따라 들어간다. 페이지가 아니라 JSON 하나만 나온다.
outputs = ["JSON"]
[build]
  list = "never"
[sitemap]
  disable = true
+++
