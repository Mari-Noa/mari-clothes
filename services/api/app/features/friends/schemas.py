from pydantic import BaseModel, EmailStr

from app.features.closet.schemas import ItemOut, SectionOut


class FriendIn(BaseModel):
    email: EmailStr


class Person(BaseModel):
    id: int  # the friendship's id: accept or remove with it
    user_id: int
    name: str


class FriendsOut(BaseModel):
    friends: list[Person]
    incoming: list[Person]  # asked you, waiting for your yes
    outgoing: list[Person]  # you asked, waiting for theirs


class FriendCloset(BaseModel):
    name: str
    sections: list[SectionOut]
    items: list[ItemOut]
